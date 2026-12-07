-- Supabase SQL Schema & Security Policies (RLS)
-- Copy and run this script in the Supabase SQL Editor to set up your database.

-- 1. Create user_profiles table (for mapping usernames to emails and public profiles)
create table if not exists public.user_profiles (
  id uuid references auth.users on delete cascade primary key,
  username text unique not null,
  email text unique not null,
  created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row-Level Security (RLS) on user_profiles
alter table public.user_profiles enable row level security;

-- Policies for user_profiles
create policy "Allow public read access to profiles" 
  on public.user_profiles 
  for select 
  using (true);

create policy "Allow users to update their own profiles" 
  on public.user_profiles 
  for update 
  using (auth.uid() = id);

-- 2. Create user_progress table (for syncing streaks, completions, and progress)
create table if not exists public.user_progress (
  id uuid references auth.users on delete cascade primary key,
  total_athkar_count integer default 0 not null,
  current_streak integer default 0 not null,
  longest_streak integer default 0 not null,
  completion_history jsonb default '{}'::jsonb not null,
  grace_used_dates text[] default '{}'::text[] not null,
  updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row-Level Security (RLS) on user_progress
alter table public.user_progress enable row level security;

-- Policies for user_progress (Only the user can access and modify their own progress)
create policy "Allow users to read their own progress" 
  on public.user_progress 
  for select 
  using (auth.uid() = id);

create policy "Allow users to modify their own progress" 
  on public.user_progress 
  for all 
  using (auth.uid() = id);

-- 3. Trigger Function: Sync new auth users to profiles & pre-create progress automatically
create or replace function public.handle_new_user()
returns trigger as $$
begin
  -- Insert into public.user_profiles
  insert into public.user_profiles (id, username, email)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    new.email
  );
  
  -- Pre-create user_progress row
  insert into public.user_progress (id)
  values (new.id);
  
  return new;
end;
$$ language plpgsql security definer;

-- Trigger to execute on signup
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
