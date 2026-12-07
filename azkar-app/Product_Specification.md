# Product Specification Document (PRD) - Azkar App

## 1. Product Overview
**Name:** Azkar App (أذكار المسلم)
**Platform:** Cross-platform Mobile Application (React Native / Expo / Web)
**Purpose:** A modern, premium, and feature-rich Islamic application designed to help Muslims maintain their daily Dhikr (remembrance of Allah). The app offers an unparalleled aesthetic experience ("Sacred Midnight" Glassmorphism theme) combined with robust progress tracking, offline-first data management, and deep customization.

## 2. Target Audience
Muslims worldwide who seek a distraction-free, aesthetically pleasing, and highly functional mobile application to read, track, and manage their daily prayers and supplications (Athkar) consistently.

## 3. Core Features & Requirements

### 3.1. Extensive Athkar Library
- **Pre-loaded Content:** The app ships with a comprehensive JSON dataset containing structured Athkar categorized by occasions (e.g., Morning, Evening, Before Sleep, After Prayer).
- **Quranic Typography:** Authentic Quranic verses within the Athkar use specialized typography (`KFGQPC_Hafs` font) automatically detected via regex for perfect readability.

### 3.2. Advanced Tasbeeh & Progress Tracking
- **Smart Counters:** Each Zekr has an individual target counter. A beautifully animated SVG Progress Ring updates as the user taps.
- **Category Completion:** A dynamic progress bar calculates the completion ratio of entire categories and groups (e.g., "Today's Ward").
- **Haptic Feedback:** Tactile feedback on taps provides a physical connection to the digital Tasbeeh.

### 3.3. Smart Session Persistence
- **State Hydration:** If a user partially completes a category and leaves, returning on the same day prompts a "Resume Session" modal.
- **Date-Based Reset:** The app automatically resets all counters at midnight, ensuring a fresh start for daily routines without mutating the core dataset.

### 3.4. Personalization & Customization (Favorites & Reordering)
- **Favorites System:** Users can instantly favorite any Zekr via a star icon. A dedicated "Favorites" screen displays these saved items using a high-performance `FlashList`.
- **Custom Ordering:** Users can reorder Athkar within a category using "Move Up" and "Move Down" actions. The custom order is persisted locally.
- **Custom Athkar:** Users can add, edit, and delete their own custom supplications seamlessly integrated into the main lists.

### 3.5. Analytics
- **Visit Tracking:** The app records the number of visits to each category, displaying the metric unobtrusively on category cards to encourage habit building.

### 3.6. Premium UI/UX Aesthetic
- **Sacred Midnight Theme:** A dark-mode dominant design language featuring deep blacks, vibrant gold/secondary accents, and glassmorphism panels.
- **Smooth Animations:** Powered by React Native Reanimated, interactions (like tapping a Zekr or opening a modal) are fluid and responsive.

## 4. Technical Architecture
- **Framework:** React Native with Expo Router (File-based routing).
- **State Management:** Zustand for global state logic.
- **Local Storage:** `react-native-mmkv` for lightning-fast, synchronous key-value storage (No SQL overhead).
- **Data Flow:** The core `azkar_obj.json` is strictly read-only. User mutations (progress, favorites, custom items) are stored in MMKV and merged via hydration engines at runtime.

## 5. User Flows
1. **Daily Routine:** User opens the app -> Views "Today's Progress" ring -> Selects "Morning Athkar" -> Taps through the cards to increment counters until 100% complete.
2. **Resuming Work:** User finishes 50% of "Evening Athkar" -> Closes app -> Returns later -> Prompts to continue -> Finishes the remaining 50%.
3. **Customization:** User long-presses an item -> Moves it up for higher priority -> Clicks the Star icon to add to Favorites -> Navigates to the Favorites tab to see a curated list.

## 6. Testing Requirements (For TestSprite)
- Ensure the application boots without crashes on Web/iOS/Android.
- Validate that tapping an Athkar card correctly increments its counter and triggers completion state.
- Confirm that session persistence logic holds (Date-based resets).
- Test state hydrations (Favorites persistence, Custom ordering).
- Verify UI responsiveness across different simulated device sizes.
