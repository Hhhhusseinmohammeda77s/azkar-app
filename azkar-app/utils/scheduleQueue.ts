// utils/scheduleQueue.ts — طابور تسلسل عمليات جدولة الإشعارات (قابل للاختبار).
// 01-2: التأجيل كان يجدول مباشرة متجاوزًا الطابور، فإعادة جدولة شاملة
// متزامنة (cancelAll ثم جدولة) قد تلغيه بعد نجاحه. كل العمليات هنا
// ذرّية بالنسبة لأخواتها: تعمل بالترتيب، وفشل واحدة لا يعطّل الباقي.

export const createScheduleQueue = () => {
  let queue: Promise<unknown> = Promise.resolve();
  return <T,>(operation: () => Promise<T>): Promise<T> => {
    const run = queue.then(operation, operation);
    queue = run.catch(() => {});
    return run;
  };
};
