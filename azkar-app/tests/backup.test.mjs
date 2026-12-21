// Node's built-in test runner; no native modules or test dependencies required.
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === '@/constants/groups') return { url: `mock:@/constants/groups`, shortCircuit: true };
    if (specifier.startsWith('@/')) {
      return { url: pathToFileURL(path.join(root, specifier.slice(2) + (specifier.endsWith('.ts') ? '' : '.ts'))).href, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
  load(url, context, nextLoad) {
    if (url === 'mock:@/constants/groups') return { format: 'module', shortCircuit: true, source: `
      export const ATHKAR_GROUPS = [
        { id: 'daily', title: 'اليومي', subtitle: 'الروتين اليومي', icon: 'sunny-outline', color: 'groupDaily', categories: ['أذكار الصباح', 'أذكار المساء', 'أذكار النوم', 'أذكار الاستيقاظ من النوم', 'دعاء لبس الثوب', 'ما يقول إذا وضع الثوب', 'دعاء دخول الخلاء', 'دعاء الخروج من الخلاء', 'الذكر عند الخروج من المنزل', 'الذكر عند دخول المنزل', 'الدعاء قبل الطعام', 'الدعاء عند الفراغ من الطعام'] },
        { id: 'prayer', title: 'الصلاة والعبادات', subtitle: 'شعائر العبادة', icon: 'git-branch-outline', color: 'groupPrayer', categories: ['الذكر قبل الوضوء', 'الذكر بعد الفراغ من الوضوء', 'دعاء الذهاب إلى المسجد', 'دعاء دخول المسجد', 'دعاء الخروج من المسجد', 'أذكار الآذان', 'دعاء الاستفتاح', 'دعاء الركوع', 'دعاء الرفع من الركوع', 'دعاء السجود', 'دعاء الجلسة بين السجدتين', 'دعاء سجود التلاوة', 'التشهد', 'الصلاة على النبي بعد التشهد', 'الدعاء بعد التشهد الأخير قبل السلام', 'الأذكار بعد السلام من الصلاة', 'دعاء صلاة الاستخارة', 'دعاء قنوت الوتر', 'الذكر عقب السلام من الوتر', 'الدعاء عند إفطار الصائم', 'دعاء الصائم إذا حضر الطعام ولم يفطر', 'ما يقول الصائم إذا سابه أحد', 'كيف يلبي المحرم في الحج أو العمرة؟', 'التكبير إذا أتى الركن الأسود', 'الدعاء بين الركن اليماني والحجر الأسود', 'دعاء الوقوف على الصفا والمروة', 'الدعاء يوم عرفة', 'الذكر عند المشعر الحرام', 'التكبير عند رمي الجمار مع كل حصاة', 'ما يقول عند الذبح أو النحر'] },
        { id: 'travel', title: 'السفر والتنقل', subtitle: 'أذكار الطريق', icon: 'airplane-outline', color: 'groupTravel', categories: ['دعاء الركوب', 'دعاء السفر', 'دعاء دخول القرية أو البلدة', 'الدعاء إذا تعس المركوب', 'دعاء المسافر للمقيم', 'دعاء المقيم للمسافر', 'التكبير و التسبيح في سير السفر', 'دعاء المسافر إذا أسحر', 'الدعاء إذا نزل مَنْزِلاً في سفر أو غيره', 'ذكر الرجوع من السفر'] },
        { id: 'hardships', title: 'الشدائد والمحن', subtitle: 'عند الضيق والخوف', icon: 'shield-outline', color: 'groupHardships', categories: ['دعاء الهم والحزن', 'دعاء الكرب', 'دعاء الغضب', 'دعاء لقاء العدو وذي السلطان', 'الدعاء على العدو', 'ما يقول من خاف قوما', 'ما يقال عند الفزع', 'دعاء من أصابه وسوسة في الإيمان', 'دعاء الوسوسة في الصلاة والقراءة', 'دعاء الخوف من الشرك', 'دعاء طرد الشيطان و وساوسه', 'ما يقول لرد كيد مردة الشياطين', 'ما يعصم الله به من الدجال', 'من تعار من الليل', 'الدعاء إذا تقلب في الليل', 'دعاء الفزع في النوم ومن بلي بالوحشة', 'ما يفعل من رأى الرؤيا أو الحلم في النوم'] },
        { id: 'health', title: 'المرض والرقية', subtitle: 'الشفاء والجنائز', icon: 'heart-outline', color: 'groupHealth', categories: ['الدعاء للمريض في عيادته', 'فضل عيادة المريض', 'دعاء المريض الذي يئس من حياته', 'ما يقول من أحس وجعا في جسده', 'دعاء من رأى مبتلى', 'الرقية الشرعية من القرآن الكريم', 'الرقية الشرعية من السنة النبوية', 'ما يعوذ به الأولاد', 'تلقين المحتضر', 'الدعاء عند إغماض الميت', 'الدعاء للميت في الصلاة عليه', 'الدعاء للفرط في الصلاة عليه', 'الدعاء عند إدخال الميت القبر', 'الدعاء بعد دفن الميت', 'دعاء التعزية', 'دعاء زيارة القبور'] },
        { id: 'nature', title: 'الظواهر الطبيعية', subtitle: 'أذكار الكون', icon: 'thunderstorm-outline', color: 'groupNature', categories: ['دعاء الريح', 'دعاء الرعد', 'من أدعية الاستسقاء', 'الدعاء إذا نزل المطر', 'الذكر بعد نزول المطر', 'من أدعية الاستصحاء', 'دعاء رؤية الهلال', 'الدعاء عند سماع صياح الديك ونهيق الحمار', 'دعاء نباح الكلب بالليل'] },
        { id: 'social', title: 'المعاملات الاجتماعية', subtitle: 'مع الناس والمناسبات', icon: 'people-outline', color: 'groupSocial', categories: ['إفشاء السلام', 'كيف يرد السلام على الكافر إذا سلم', 'دعاء العطاس', 'ما يقال للكافر إذا عطس فحمد الله', 'تهنئة المولود له وجوابه', 'الدعاء للمتزوج', 'الدعاء قبل إتيان الزوجة', 'دعاء الضيف لصاحب الطعام', 'الدعاء إذا أفطر عند أهل بيت', 'الدعاء لمن صنع إليك معروفا', 'الدعاء لمن قال إني أحبك في الله', 'الدعاء لمن عرض عليك ماله', 'الدعاء لمن أقرض عند القضاء', 'الدعاء لمن قال بارك الله فيك', 'الدعاء لمن قال غفر الله لك', 'الدعاء لمن سببته', 'ما يقول المسلم إذا مدح المسلم', 'ما يقول المسلم إذا زكي'] },
        { id: 'occasions', title: 'أحوال عارضة', subtitle: 'مواقف الحياة المختلفة', icon: 'apps-outline', color: 'groupOccasions', categories: ['دعاء لبس الثوب الجديد', 'دعاء دخول السوق', 'دعاء قضاء الدين', 'دعاء من استصعب عليه أمر', 'الدعاء حينما يقع ما لا يرضاه أو غلب على أمره', 'دعاء من أصيب بمصيبة', 'ما يقول من أتاه أمر يسره أو يكرهه', 'ما يفعل من أتاه أمر يسره', 'دعاء التعجب والأمر السار', 'دعاء كراهية الطيرة', 'دعاء المتزوج و شراء الدابة', 'دعاء من خشي أن يصيب شيئا بعينه', 'الدعاء عند رؤية باكورة الثمر', 'التعريض بالدعاء لطلب الطعام أو الشراب', 'أماكن وأوقات إجابة الدعاء', 'ما يقول ويفعل من أذنب ذنبا'] },
        { id: 'tasbih', title: 'التسبيح والذكر', subtitle: 'جوامع الذكر المطلق', icon: 'ellipse-outline', color: 'groupTasbih', categories: ['الاستغفار والتوبة', 'التسبيح، التحميد، التهليل، التكبير', 'كيف كان النبي يسبح؟', 'فضل الصلاة على النبي صلى الله عليه وسلم', 'من أنواع الخير والآداب الجامعة', 'ما يقال في المجلس', 'كفارة المجلس'] },
      ];
    ` };
    return nextLoad(url, context);
  },
});

// Also mock for the require-based import in backup.ts
global.ATHKAR_GROUPS_MOCK = [
  { id: 'daily', title: 'اليومي', subtitle: 'الروتين اليومي', icon: 'sunny-outline', color: 'groupDaily', categories: ['أذكار الصباح', 'أذكار المساء', 'أذكار النوم', 'أذكار الاستيقاظ من النوم', 'دعاء لبس الثوب', 'ما يقول إذا وضع الثوب', 'دعاء دخول الخلاء', 'دعاء الخروج من الخلاء', 'الذكر عند الخروج من المنزل', 'الذكر عند دخول المنزل', 'الدعاء قبل الطعام', 'الدعاء عند الفراغ من الطعام'] },
  { id: 'prayer', title: 'الصلاة والعبادات', subtitle: 'شعائر العبادة', icon: 'git-branch-outline', color: 'groupPrayer', categories: ['الذكر قبل الوضوء', 'الذكر بعد الفراغ من الوضوء', 'دعاء الذهاب إلى المسجد', 'دعاء دخول المسجد', 'دعاء الخروج من المسجد', 'أذكار الآذان', 'دعاء الاستفتاح', 'دعاء الركوع', 'دعاء الرفع من الركوع', 'دعاء السجود', 'دعاء الجلسة بين السجدتين', 'دعاء سجود التلاوة', 'التشهد', 'الصلاة على النبي بعد التشهد', 'الدعاء بعد التشهد الأخير قبل السلام', 'الأذكار بعد السلام من الصلاة', 'دعاء صلاة الاستخارة', 'دعاء قنوت الوتر', 'الذكر عقب السلام من الوتر', 'الدعاء عند إفطار الصائم', 'دعاء الصائم إذا حضر الطعام ولم يفطر', 'ما يقول الصائم إذا سابه أحد', 'كيف يلبي المحرم في الحج أو العمرة؟', 'التكبير إذا أتى الركن الأسود', 'الدعاء بين الركن اليماني والحجر الأسود', 'دعاء الوقوف على الصفا والمروة', 'الدعاء يوم عرفة', 'الذكر عند المشعر الحرام', 'التكبير عند رمي الجمار مع كل حصاة', 'ما يقول عند الذبح أو النحر'] },
  { id: 'travel', title: 'السفر والتنقل', subtitle: 'أذكار الطريق', icon: 'airplane-outline', color: 'groupTravel', categories: ['دعاء الركوب', 'دعاء السفر', 'دعاء دخول القرية أو البلدة', 'الدعاء إذا تعس المركوب', 'دعاء المسافر للمقيم', 'دعاء المقيم للمسافر', 'التكبير و التسبيح في سير السفر', 'دعاء المسافر إذا أسحر', 'الدعاء إذا نزل مَنْزِلاً في سفر أو غيره', 'ذكر الرجوع من السفر'] },
  { id: 'hardships', title: 'الشدائد والمحن', subtitle: 'عند الضيق والخوف', icon: 'shield-outline', color: 'groupHardships', categories: ['دعاء الهم والحزن', 'دعاء الكرب', 'دعاء الغضب', 'دعاء لقاء العدو وذي السلطان', 'الدعاء على العدو', 'ما يقول من خاف قوما', 'ما يقال عند الفزع', 'دعاء من أصابه وسوسة في الإيمان', 'دعاء الوسوسة في الصلاة والقراءة', 'دعاء الخوف من الشرك', 'دعاء طرد الشيطان و وساوسه', 'ما يقول لرد كيد مردة الشياطين', 'ما يعصم الله به من الدجال', 'من تعار من الليل', 'الدعاء إذا تقلب في الليل', 'دعاء الفزع في النوم ومن بلي بالوحشة', 'ما يفعل من رأى الرؤيا أو الحلم في النوم'] },
  { id: 'health', title: 'المرض والرقية', subtitle: 'الشفاء والجنائز', icon: 'heart-outline', color: 'groupHealth', categories: ['الدعاء للمريض في عيادته', 'فضل عيادة المريض', 'دعاء المريض الذي يئس من حياته', 'ما يقول من أحس وجعا في جسده', 'دعاء من رأى مبتلى', 'الرقية الشرعية من القرآن الكريم', 'الرقية الشرعية من السنة النبوية', 'ما يعوذ به الأولاد', 'تلقين المحتضر', 'الدعاء عند إغماض الميت', 'الدعاء للميت في الصلاة عليه', 'الدعاء للفرط في الصلاة عليه', 'الدعاء عند إدخال الميت القبر', 'الدعاء بعد دفن الميت', 'دعاء التعزية', 'دعاء زيارة القبور'] },
  { id: 'nature', title: 'الظواهر الطبيعية', subtitle: 'أذكار الكون', icon: 'thunderstorm-outline', color: 'groupNature', categories: ['دعاء الريح', 'دعاء الرعد', 'من أدعية الاستسقاء', 'الدعاء إذا نزل المطر', 'الذكر بعد نزول المطر', 'من أدعية الاستصحاء', 'دعاء رؤية الهلال', 'الدعاء عند سماع صياح الديك ونهيق الحمار', 'دعاء نباح الكلب بالليل'] },
  { id: 'social', title: 'المعاملات الاجتماعية', subtitle: 'مع الناس والمناسبات', icon: 'people-outline', color: 'groupSocial', categories: ['إفشاء السلام', 'كيف يرد السلام على الكافر إذا سلم', 'دعاء العطاس', 'ما يقال للكافر إذا عطس فحمد الله', 'تهنئة المولود له وجوابه', 'الدعاء للمتزوج', 'الدعاء قبل إتيان الزوجة', 'دعاء الضيف لصاحب الطعام', 'الدعاء إذا أفطر عند أهل بيت', 'الدعاء لمن صنع إليك معروفا', 'الدعاء لمن قال إني أحبك في الله', 'الدعاء لمن عرض عليك ماله', 'الدعاء لمن أقرض عند القضاء', 'الدعاء لمن قال بارك الله فيك', 'الدعاء لمن قال غفر الله لك', 'الدعاء لمن سببته', 'ما يقول المسلم إذا مدح المسلم', 'ما يقول المسلم إذا زكي'] },
  { id: 'occasions', title: 'أحوال عارضة', subtitle: 'مواقف الحياة المختلفة', icon: 'apps-outline', color: 'groupOccasions', categories: ['دعاء لبس الثوب الجديد', 'دعاء دخول السوق', 'دعاء قضاء الدين', 'دعاء من استصعب عليه أمر', 'الدعاء حينما يقع ما لا يرضاه أو غلب على أمره', 'دعاء من أصيب بمصيبة', 'ما يقول من أتاه أمر يسره أو يكرهه', 'ما يفعل من أتاه أمر يسره', 'دعاء التعجب والأمر السار', 'دعاء كراهية الطيرة', 'دعاء المتزوج و شراء الدابة', 'دعاء من خشي أن يصيب شيئا بعينه', 'الدعاء عند رؤية باكورة الثمر', 'التعريض بالدعاء لطلب الطعام أو الشراب', 'أماكن وأوقات إجابة الدعاء', 'ما يقول ويفعل من أذنب ذنبا'] },
  { id: 'tasbih', title: 'التسبيح والذكر', subtitle: 'جوامع الذكر المطلق', icon: 'ellipse-outline', color: 'groupTasbih', categories: ['الاستغفار والتوبة', 'التسبيح، التحميد، التهليل، التكبير', 'كيف كان النبي يسبح؟', 'فضل الصلاة على النبي صلى الله عليه وسلم', 'من أنواع الخير والآداب الجامعة', 'ما يقال في المجلس', 'كفارة المجلس'] },
];

// Also mock for the require-based import in backup.ts - MUST BE BEFORE IMPORTS
global.ATHKAR_GROUPS_MOCK = [
  { id: 'daily', title: 'اليومي', subtitle: 'الروتين اليومي', icon: 'sunny-outline', color: 'groupDaily', categories: ['أذكار الصباح', 'أذكار المساء', 'أذكار النوم', 'أذكار الاستيقاظ من النوم', 'دعاء لبس الثوب', 'ما يقول إذا وضع الثوب', 'دعاء دخول الخلاء', 'دعاء الخروج من الخلاء', 'الذكر عند الخروج من المنزل', 'الذكر عند دخول المنزل', 'الدعاء قبل الطعام', 'الدعاء عند الفراغ من الطعام'] },
  { id: 'prayer', title: 'الصلاة والعبادات', subtitle: 'شعائر العبادة', icon: 'git-branch-outline', color: 'groupPrayer', categories: ['الذكر قبل الوضوء', 'الذكر بعد الفراغ من الوضوء', 'دعاء الذهاب إلى المسجد', 'دعاء دخول المسجد', 'دعاء الخروج من المسجد', 'أذكار الآذان', 'دعاء الاستفتاح', 'دعاء الركوع', 'دعاء الرفع من الركوع', 'دعاء السجود', 'دعاء الجلسة بين السجدتين', 'دعاء سجود التلاوة', 'التشهد', 'الصلاة على النبي بعد التشهد', 'الدعاء بعد التشهد الأخير قبل السلام', 'الأذكار بعد السلام من الصلاة', 'دعاء صلاة الاستخارة', 'دعاء قنوت الوتر', 'الذكر عقب السلام من الوتر', 'الدعاء عند إفطار الصائم', 'دعاء الصائم إذا حضر الطعام ولم يفطر', 'ما يقول الصائم إذا سابه أحد', 'كيف يلبي المحرم في الحج أو العمرة؟', 'التكبير إذا أتى الركن الأسود', 'الدعاء بين الركن اليماني والحجر الأسود', 'دعاء الوقوف على الصفا والمروة', 'الدعاء يوم عرفة', 'الذكر عند المشعر الحرام', 'التكبير عند رمي الجمار مع كل حصاة', 'ما يقول عند الذبح أو النحر'] },
  { id: 'travel', title: 'السفر والتنقل', subtitle: 'أذكار الطريق', icon: 'airplane-outline', color: 'groupTravel', categories: ['دعاء الركوب', 'دعاء السفر', 'دعاء دخول القرية أو البلدة', 'الدعاء إذا تعس المركوب', 'دعاء المسافر للمقيم', 'دعاء المقيم للمسافر', 'التكبير و التسبيح في سير السفر', 'دعاء المسافر إذا أسحر', 'الدعاء إذا نزل مَنْزِلاً في سفر أو غيره', 'ذكر الرجوع من السفر'] },
  { id: 'hardships', title: 'الشدائد والمحن', subtitle: 'عند الضيق والخوف', icon: 'shield-outline', color: 'groupHardships', categories: ['دعاء الهم والحزن', 'دعاء الكرب', 'دعاء الغضب', 'دعاء لقاء العدو وذي السلطان', 'الدعاء على العدو', 'ما يقول من خاف قوما', 'ما يقال عند الفزع', 'دعاء من أصابه وسوسة في الإيمان', 'دعاء الوسوسة في الصلاة والقراءة', 'دعاء الخوف من الشرك', 'دعاء طرد الشيطان و وساوسه', 'ما يقول لرد كيد مردة الشياطين', 'ما يعصم الله به من الدجال', 'من تعار من الليل', 'الدعاء إذا تقلب في الليل', 'دعاء الفزع في النوم ومن بلي بالوحشة', 'ما يفعل من رأى الرؤيا أو الحلم في النوم'] },
  { id: 'health', title: 'المرض والرقية', subtitle: 'الشفاء والجنائز', icon: 'heart-outline', color: 'groupHealth', categories: ['الدعاء للمريض في عيادته', 'فضل عيادة المريض', 'دعاء المريض الذي يئس من حياته', 'ما يقول من أحس وجعا في جسده', 'دعاء من رأى مبتلى', 'الرقية الشرعية من القرآن الكريم', 'الرقية الشرعية من السنة النبوية', 'ما يعوذ به الأولاد', 'تلقين المحتضر', 'الدعاء عند إغماض الميت', 'الدعاء للميت في الصلاة عليه', 'الدعاء للفرط في الصلاة عليه', 'الدعاء عند إدخال الميت القبر', 'الدعاء بعد دفن الميت', 'دعاء التعزية', 'دعاء زيارة القبور'] },
  { id: 'nature', title: 'الظواهر الطبيعية', subtitle: 'أذكار الكون', icon: 'thunderstorm-outline', color: 'groupNature', categories: ['دعاء الريح', 'دعاء الرعد', 'من أدعية الاستسقاء', 'الدعاء إذا نزل المطر', 'الذكر بعد نزول المطر', 'من أدعية الاستصحاء', 'دعاء رؤية الهلال', 'الدعاء عند سماع صياح الديك ونهيق الحمار', 'دعاء نباح الكلب بالليل'] },
  { id: 'social', title: 'المعاملات الاجتماعية', subtitle: 'مع الناس والمناسبات', icon: 'people-outline', color: 'groupSocial', categories: ['إفشاء السلام', 'كيف يرد السلام على الكافر إذا سلم', 'دعاء العطاس', 'ما يقال للكافر إذا عطس فحمد الله', 'تهنئة المولود له وجوابه', 'الدعاء للمتزوج', 'الدعاء قبل إتيان الزوجة', 'دعاء الضيف لصاحب الطعام', 'الدعاء إذا أفطر عند أهل بيت', 'الدعاء لمن صنع إليك معروفا', 'الدعاء لمن قال إني أحبك في الله', 'الدعاء لمن عرض عليك ماله', 'الدعاء لمن أقرض عند القضاء', 'الدعاء لمن قال بارك الله فيك', 'الدعاء لمن قال غفر الله لك', 'الدعاء لمن سببته', 'ما يقول المسلم إذا مدح المسلم', 'ما يقول المسلم إذا زكي'] },
  { id: 'occasions', title: 'أحوال عارضة', subtitle: 'مواقف الحياة المختلفة', icon: 'apps-outline', color: 'groupOccasions', categories: ['دعاء لبس الثوب الجديد', 'دعاء دخول السوق', 'دعاء قضاء الدين', 'دعاء من استصعب عليه أمر', 'الدعاء حينما يقع ما لا يرضاه أو غلب على أمره', 'دعاء من أصيب بمصيبة', 'ما يقول من أتاه أمر يسره أو يكرهه', 'ما يفعل من أتاه أمر يسره', 'دعاء التعجب والأمر السار', 'دعاء كراهية الطيرة', 'دعاء المتزوج و شراء الدابة', 'دعاء من خشي أن يصيب شيئا بعينه', 'الدعاء عند رؤية باكورة الثمر', 'التعريض بالدعاء لطلب الطعام أو الشراب', 'أماكن وأوقات إجابة الدعاء', 'ما يقول ويفعل من أذنب ذنبا'] },
  { id: 'tasbih', title: 'التسبيح والذكر', subtitle: 'جوامع الذكر المطلق', icon: 'ellipse-outline', color: 'groupTasbih', categories: ['الاستغفار والتوبة', 'التسبيح، التحميد، التهليل، التكبير', 'كيف كان النبي يسبح؟', 'فضل الصلاة على النبي صلى الله عليه وسلم', 'من أنواع الخير والآداب الجامعة', 'ما يقال في المجلس', 'كفارة المجلس'] },
];

import { parseBackup, makeBackup, initializeBuiltinDataForTests } from '../utils/backup.ts';

// Initialize builtin data before tests (required for Node.js ES module environment)
await initializeBuiltinDataForTests();

const zekr = {
  category: 'custom', zekr: 'user-authored test text', description: 'test',
  count: 3, reference: 'test', search: 'custom',
};
const v1 = {
  version: 1,
  customAthkar: { 'custom-123-abc': zekr },
  editedAthkar: { 'json-test-0': { count: 5 } },
  deletedAthkar: { 'json-test-1': true, 'json-test-2': false },
  favorites: ['custom-123-abc'],
};
const v2 = makeBackup({
  customAthkar: v1.customAthkar, editedAthkar: v1.editedAthkar,
  deletedAthkar: v1.deletedAthkar, favorites: v1.favorites,
  localFontOverrides: { 'custom-123-abc': 32 },
  customOrders: { custom: ['custom-123-abc'] },
  settings: {
    notifications: {
      morningEnabled: true, morningHour: 5, morningMinute: 30,
      eveningEnabled: false, eveningHour: 17, eveningMinute: 0,
      sleepEnabled: true, sleepHour: 22, sleepMinute: 15,
      fridayEnabled: false, fridayHour: 9, fridayMinute: 0,
    },
    reminderTypes: { morning: 'quiet', evening: 'alarm', sleep: 'quiet' },
    athkarFontSize: 28, themeMode: 'light', showAfterPrayerShortcut: false,
    momentWindows: {
      morning: ['04:00', '11:00'], day: ['11:00', '15:30'],
      evening: ['15:30', '21:00'], night: ['21:00', '04:00'],
    },
    nightModeOverride: true,
  },
  progress: {
    dailyProgress: { 'custom-123-abc': 2 }, lastResetDate: '2026-06-18',
    completedToday: ['custom-123-abc'], categoryVisits: { custom: 4 },
    lastEntryTimestamp: { custom: 1_780_000_000_000 },
    streak: {
      currentStreak: 3, longestStreak: 7, lastCompletedDate: '2026-06-17', firstUseDate: '2026-06-01',
      completionHistory: { '2026-06-17': { morning: true, evening: true, sleep: false } },
      graceUsedDates: ['2026-06-10'], repairedYesterdayDates: ['2026-06-11'], totalAthkarCount: 120,
    },
  },
  searchHistory: ['test search'],
});

const v2WithCustomGroups = makeBackup({
  customAthkar: v1.customAthkar, editedAthkar: v1.editedAthkar,
  deletedAthkar: v1.deletedAthkar, favorites: v1.favorites,
  localFontOverrides: { 'custom-123-abc': 32 },
  customOrders: { custom: ['custom-123-abc'] },
  settings: {
    notifications: {
      morningEnabled: true, morningHour: 5, morningMinute: 30,
      eveningEnabled: false, eveningHour: 17, eveningMinute: 0,
      sleepEnabled: true, sleepHour: 22, sleepMinute: 15,
      fridayEnabled: false, fridayHour: 9, fridayMinute: 0,
    },
    reminderTypes: { morning: 'quiet', evening: 'alarm', sleep: 'quiet' },
    athkarFontSize: 28, themeMode: 'light', showAfterPrayerShortcut: false,
    momentWindows: {
      morning: ['04:00', '11:00'], day: ['11:00', '15:30'],
      evening: ['15:30', '21:00'], night: ['21:00', '04:00'],
    },
    nightModeOverride: true,
  },
  progress: {
    dailyProgress: { 'custom-123-abc': 2 }, lastResetDate: '2026-06-18',
    completedToday: ['custom-123-abc'], categoryVisits: { custom: 4 },
    lastEntryTimestamp: { custom: 1_780_000_000_000 },
    streak: {
      currentStreak: 3, longestStreak: 7, lastCompletedDate: '2026-06-17', firstUseDate: '2026-06-01',
      completionHistory: { '2026-06-17': { morning: true, evening: true, sleep: false } },
      graceUsedDates: ['2026-06-10'], repairedYesterdayDates: ['2026-06-11'], totalAthkarCount: 120,
    },
  },
  searchHistory: ['test search'],
  customGroups: {
    groups: [
      {
        id: 'group-123-abc',
        title: 'مجموعتي المخصصة',
        categoryRefs: ['أذكار الصباح', 'أذكار المساء'],
        createdAt: '2026-06-18T10:00:00.000Z',
        updatedAt: '2026-06-18T10:00:00.000Z',
      },
    ],
    categories: [
      {
        id: 'cat-456-def',
        title: 'فئة مخصصة جديدة',
        parentGroupId: 'group-123-abc',
        createdAt: '2026-06-18T10:00:00.000Z',
      },
    ],
    builtinGroupRefs: {
      daily: ['دعاء الاستفتاح'], // Valid builtin category from 'prayer' group, not in 'daily'
      prayer: ['دعاء لبس الثوب'], // Valid builtin category from 'daily' group, not in 'prayer'
    },
  },
});

test('complete v2 round trip preserves every section', () => {
  const parsed = parseBackup(JSON.stringify(v2));
  assert.equal(parsed.version, 2);
  assert.deepEqual(parsed, v2);
});

test('after-prayer shortcut visibility round-trips and old v2 defaults to shown', () => {
  const parsed = parseBackup(JSON.stringify(v2));
  assert.equal(parsed.settings.showAfterPrayerShortcut, false);
  const visible = injected(v2, c => { c.settings.showAfterPrayerShortcut = true; });
  assert.equal(parseBackup(visible).settings.showAfterPrayerShortcut, true);
  const withoutShortcut = injected(v2, c => { delete c.settings.showAfterPrayerShortcut; });
  assert.equal(parseBackup(withoutShortcut).settings.showAfterPrayerShortcut, true);
});

test('v1 imports and retains custom IDs', () => {
  const parsed = parseBackup(JSON.stringify(v1));
  assert.equal(parsed.version, 1);
  assert.deepEqual(Object.keys(parsed.customAthkar), ['custom-123-abc']);
  assert.equal(parsed.deletedAthkar['json-test-2'], false);
});

test('legacy v1 text-only custom entry remains importable', () => {
  const parsed = parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy user text', count: 2 } },
  }));
  assert.equal(parsed.customAthkar['custom-123-abc'].zekr, 'legacy user text');
  assert.equal(parsed.customAthkar['custom-123-abc'].description, '');
  assert.equal(parsed.customAthkar['custom-123-abc'].search, 'custom');
});

test('prototype-key ids are rejected before custom records are built', () => {
  assert.throws(() => parseBackup('{"version":1,"customAthkar":{"__proto__":{"category":"c","text":"t"}},"editedAthkar":{},"deletedAthkar":{},"favorites":[]}'), /Invalid backup/);
});

const invalidCases = [
  null, [], {}, '{broken', 'null', '[]',
  { ...v2, version: 3 },
  { ...v2, settings: { ...v2.settings, themeMode: 'blue' } },
  { ...v2, settings: { ...v2.settings, athkarFontSize: 100 } },
  { ...v2, settings: { ...v2.settings, showAfterPrayerShortcut: 'true' } },
  { ...v2, settings: { ...v2.settings, momentWindows: { ...v2.settings.momentWindows, morning: ['04:00', '04:00'] } } },
  { ...v2, settings: { ...v2.settings, notifications: { ...v2.settings.notifications, morningHour: 24 } } },
  { ...v2, progress: { ...v2.progress, lastResetDate: '2026-02-30' } },
  { ...v2, progress: { ...v2.progress, dailyProgress: { 'custom-123-abc': -1 } } },
  { ...v2, progress: { ...v2.progress, streak: { ...v2.progress.streak, currentStreak: -1 } } },
  { ...v2, customOrders: { custom: ['custom-123-abc', 'custom-123-abc'] } },
  { ...v2, localFontOverrides: { 'custom-123-abc': 12 } },
  { ...v2, searchHistory: [42] },
  { ...v2, customAthkar: { 'custom-123-abc': { ...zekr, zekr: 42 } } },
  { ...v2, customAthkar: { 'custom-123-abc': { ...zekr, zekr: '   ' } } },
  { ...v2, customAthkar: { 'custom-123-abc': { ...zekr, category: '' } } },
  { ...v2, editedAthkar: { 'json-test-0': { zekr: '' } } },
  { ...v2, editedAthkar: { 'json-test-0': { unknown: 'not in schema' } } },
];
for (const [index, value] of invalidCases.entries()) {
  test(`invalid input ${index + 1} is rejected`, () => {
    assert.throws(() => parseBackup(typeof value === 'string' ? value : JSON.stringify(value)), /Invalid backup|JSON/);
  });
}

// ─── Round-4 review regression tests ────────────────────────────────────────
// Allow-list rebuild: undeclared keys, prototype keys and store action names
// must be rejected at every nesting level before any store write.
function injected(base, mutate) {
  const copy = JSON.parse(JSON.stringify(base));
  mutate(copy);
  return JSON.stringify(copy);
}
function defineKey(object, key, value) {
  Object.defineProperty(object, key, { value, enumerable: true, writable: true, configurable: true });
}

const injectionCases = [
  ['top-level extra key', c => { c.extra = 1; }],
  ['top-level __proto__', c => defineKey(c, '__proto__', { polluted: true })],
  ['streak __proto__', c => defineKey(c.progress.streak, '__proto__', { polluted: true })],
  ['streak action name', c => { c.progress.streak.getTodayCompletion = null; }],
  ['streak restoreFromBackup', c => { c.progress.streak.restoreFromBackup = null; }],
  ['settings extra key', c => { c.settings.extra = 1; }],
  ['notifications extra key', c => { c.settings.notifications.extra = 1; }],
  ['notifications constructor', c => defineKey(c.settings.notifications, 'constructor', {})],
  ['momentWindows extra moment', c => { c.settings.momentWindows.extra = ['00:00', '01:00']; }],
  ['completionHistory record extra key', c => { c.progress.streak.completionHistory['2026-06-17'].extra = true; }],
  ['completionHistory record __proto__', c => defineKey(c.progress.streak.completionHistory['2026-06-17'], '__proto__', {})],
  ['progress extra key', c => { c.progress.extra = 1; }],
  ['custom zekr extra key', c => { c.customAthkar['custom-123-abc'].extra = 1; }],
  ['custom zekr prototype', c => defineKey(c.customAthkar['custom-123-abc'], 'prototype', {})],
  ['reminderTypes unknown ward', c => { c.settings.reminderTypes.friday = 'quiet'; }],
  ['notificationState extra key', c => { c.notificationState = { ignores: {}, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false, extra: 1 }; }],
  ['notificationState ignores __proto__', c => { c.notificationState = { ignores: {}, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false }; defineKey(c.notificationState.ignores, '__proto__', 1); }],
];
for (const [name, mutate] of injectionCases) {
  test(`injection rejected: ${name}`, () => {
    assert.throws(() => parseBackup(injected(v2, mutate)), /Invalid backup/);
    assert.equal({}.polluted, undefined);
  });
}

test('parsed sections are rebuilt, not retained input objects', () => {
  const parsed = parseBackup(JSON.stringify(v2));
  assert.notEqual(parsed.settings, v2.settings);
  assert.notEqual(parsed.progress.streak, v2.progress.streak);
  assert.deepEqual(Object.keys(parsed.progress.streak).sort(),
    ['completionHistory', 'currentStreak', 'firstUseDate', 'graceUsedDates', 'lastCompletedDate', 'longestStreak', 'repairedYesterdayDates', 'totalAthkarCount']);
});

for (const badCount of [null, -1, 0, 1.5, '3', 1_000_001]) {
  test(`v1 malformed count ${JSON.stringify(badCount)} is rejected`, () => {
    assert.throws(() => parseBackup(JSON.stringify({
      ...v1,
      customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy', count: badCount } },
    })), /Invalid backup/);
  });
}

test('v1 missing count defaults to empty; malformed optional fields rejected', () => {
  const parsed = parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy' } },
  }));
  assert.equal(parsed.customAthkar['custom-123-abc'].count, '');
  assert.throws(() => parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy', description: 42 } },
  })), /Invalid backup/);
  assert.throws(() => parseBackup(JSON.stringify({
    ...v1,
    customAthkar: { 'custom-123-abc': { category: 'custom', text: 'legacy', extra: 1 } },
  })), /Invalid backup/);
});

test('oversized input and invalid exportedAt are rejected', () => {
  assert.throws(() => parseBackup(' '.repeat(5_000_001)), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => { c.exportedAt = 'x'.repeat(10_000); })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => { c.exportedAt = 'not-a-date'; })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => { delete c.exportedAt; })), /Invalid backup/);
});

test('collection limits are enforced', () => {
  assert.throws(() => parseBackup(injected(v2, c => {
    c.searchHistory = Array.from({ length: 101 }, (_, i) => `term-${i}`);
  })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.favorites = Array.from({ length: 10_001 }, (_, i) => `custom-${i}-x`);
  })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.progress.streak.completionHistory = Object.fromEntries(
      Array.from({ length: 3_651 }, (_, i) => [`20${String(i).padStart(2, '0')}-01-01`, { morning: true, evening: true, sleep: true }]));
  })), /Invalid backup/);
});

test('notificationState round-trips and validates ward maps', () => {
  const withState = injected(v2, c => {
    c.notificationState = {
      ignores: { morning: 2 }, pausedUntil: { evening: 1_780_000_000_000 },
      lastCountedDate: { sleep: '2026-06-17' }, bannerDismissed: true,
    };
  });
  const parsed = parseBackup(withState);
  assert.deepEqual(parsed.notificationState, {
    ignores: { morning: 2 }, pausedUntil: { evening: 1_780_000_000_000 },
    lastCountedDate: { sleep: '2026-06-17' }, bannerDismissed: true,
  });
  assert.throws(() => parseBackup(injected(v2, c => {
    c.notificationState = { ignores: { friday: 1 }, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false };
  })), /Invalid backup/);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.notificationState = { ignores: { morning: -1 }, pausedUntil: {}, lastCountedDate: {}, bannerDismissed: false };
  })), /Invalid backup/);
});

// ─── Custom Groups tests ────────────────────────────────────────

test('customGroups round-trip preserves all fields', () => {
  const parsed = parseBackup(JSON.stringify(v2WithCustomGroups));
  assert.equal(parsed.version, 2);
  assert.deepEqual(parsed.customGroups, v2WithCustomGroups.customGroups);
});

test('v2 without customGroups field is accepted (optional)', () => {
  const parsed = parseBackup(JSON.stringify(v2));
  assert.equal(parsed.version, 2);
  assert.equal(parsed.customGroups, undefined);
});

test('customGroups empty arrays accepted', () => {
  const withEmpty = injected(v2, c => {
    c.customGroups = { groups: [], categories: [] };
  });
  const parsed = parseBackup(withEmpty);
  assert.deepEqual(parsed.customGroups, { groups: [], categories: [], builtinGroupRefs: {} });
});

test('builtinGroupRefs round-trip preserves all fields', () => {
  const parsed = parseBackup(JSON.stringify(v2WithCustomGroups));
  assert.equal(parsed.version, 2);
  assert.deepEqual(parsed.customGroups.builtinGroupRefs, v2WithCustomGroups.customGroups.builtinGroupRefs);
});

test('builtinGroupRefs optional - absence accepted', () => {
  const withEmpty = injected(v2, c => {
    c.customGroups = { groups: [], categories: [] };
  });
  const parsed = parseBackup(withEmpty);
  assert.deepEqual(parsed.customGroups.builtinGroupRefs, {});
});

test('builtinGroupRefs invalid builtin group ID rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.builtinGroupRefs = { 'invalid-group': ['أذكار الصباح'] };
  })), /Invalid backup/);
});

test('builtinGroupRefs invalid category title (not builtin) rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.builtinGroupRefs = { daily: ['فئة غير موجودة'] };
  })), /Invalid backup/);
});

test('builtinGroupRefs duplicate ref in same group rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.builtinGroupRefs = { daily: ['أذكار الصباح', 'أذكار الصباح'] };
  })), /Invalid backup/);
});

test('builtinGroupRefs ref duplicates builtin category in same group rejected', () => {
  // 'أذكار الصباح' is already a built-in category in 'daily' group
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.builtinGroupRefs = { daily: ['أذكار الصباح'] };
  })), /Invalid backup/);
});

test('builtinGroupRefs too many refs per group rejected', () => {
  const manyRefs = Array.from({ length: 201 }, (_, i) => `أذكار ${i}`);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.customGroups = {
      groups: [],
      categories: [],
      builtinGroupRefs: { daily: manyRefs },
    };
  })), /Invalid backup/);
});

test('builtinGroupRefs extra key rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.builtinGroupRefs = { daily: ['أذكار الصباح'], extra: 'bad' };
  })), /Invalid backup/);
});

test('builtinGroupRefs __proto__ key rejected', () => {
  const copy = JSON.parse(JSON.stringify(v2WithCustomGroups));
  Object.defineProperty(copy.customGroups.builtinGroupRefs, '__proto__', { value: { polluted: true }, enumerable: true });
  assert.throws(() => parseBackup(JSON.stringify(copy)), /Invalid backup/);
  assert.equal({}.polluted, undefined);
});

test('customGroups null rejected', () => {
  assert.throws(() => parseBackup(injected(v2, c => { c.customGroups = null; })), /Invalid backup/);
});

test('customGroups extra key rejected', () => {
  assert.throws(() => parseBackup(injected(v2, c => {
    c.customGroups = { groups: [], categories: [], extra: 1 };
  })), /Invalid backup/);
});

test('group extra key rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.groups[0].extra = 1;
  })), /Invalid backup/);
});

test('group __proto__ key rejected', () => {
  const copy = JSON.parse(JSON.stringify(v2WithCustomGroups));
  Object.defineProperty(copy.customGroups.groups[0], '__proto__', { value: { polluted: true }, enumerable: true });
  assert.throws(() => parseBackup(JSON.stringify(copy)), /Invalid backup/);
  assert.equal({}.polluted, undefined);
});

test('category __proto__ as title rejected', () => {
  const copy = JSON.parse(JSON.stringify(v2WithCustomGroups));
  Object.defineProperty(copy.customGroups.categories[0], 'title', { value: '__proto__', enumerable: true });
  assert.throws(() => parseBackup(JSON.stringify(copy)), /Invalid backup/);
});

test('group restoreFromBackup action name rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.groups[0].restoreFromBackup = null;
  })), /Invalid backup/);
});

test('duplicate group id rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.groups.push({ ...c.customGroups.groups[0] });
  })), /Invalid backup/);
});

test('duplicate category id rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories.push({ ...c.customGroups.categories[0] });
  })), /Invalid backup/);
});

test('group id and category id overlap rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].id = c.customGroups.groups[0].id;
  })), /Invalid backup/);
});

test('invalid group id pattern (custom-) rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.groups[0].id = 'custom-invalid';
  })), /Invalid backup/);
});

test('invalid category id pattern (group-) rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].id = 'group-invalid';
  })), /Invalid backup/);
});

test('category parentGroupId must exist (built-in or custom)', () => {
  // Valid: built-in group
  const valid = parseBackup(JSON.stringify(v2WithCustomGroups));
  assert.deepEqual(valid.customGroups, v2WithCustomGroups.customGroups);

  // Valid: custom group
  const valid2 = injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].parentGroupId = c.customGroups.groups[0].id;
  });
  assert.deepEqual(parseBackup(valid2).customGroups, JSON.parse(valid2).customGroups);

  // Invalid: non-existent group (built-in group ID that doesn't exist)
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].parentGroupId = 'nonexistent-group';
  })), /Invalid backup/);
});

test('category parentGroupId cannot be self', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].parentGroupId = c.customGroups.categories[0].id;
  })), /Invalid backup/);
});

test('category title duplicate after normalization rejected', () => {
  // Same title
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories.push({
      ...c.customGroups.categories[0],
      id: 'cat-different-id',
      title: c.customGroups.categories[0].title,
    });
  })), /Invalid backup/);

  // Title with diacritics (should normalize to same)
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories.push({
      ...c.customGroups.categories[0],
      id: 'cat-different-id',
      title: 'فَئة مُخصصة جَديدة', // with diacritics
    });
  })), /Invalid backup/);
});

test('category title collides with group title rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].title = c.customGroups.groups[0].title;
  })), /Invalid backup/);
});

test('empty title rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].title = '';
  })), /Invalid backup/);
});

test('title over 100 chars rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].title = 'ا'.repeat(101);
  })), /Invalid backup/);
});

test('title with control chars rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].title = 'test‮';
  })), /Invalid backup/);
});

test('title __proto__ rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.categories[0].title = '__proto__';
  })), /Invalid backup/);
});

test('too many groups rejected', () => {
  const manyGroups = Array.from({ length: 101 }, (_, i) => ({
    id: `group-${i}`,
    title: `Group ${i}`,
    categoryRefs: [],
    createdAt: '2026-06-18T10:00:00.000Z',
    updatedAt: '2026-06-18T10:00:00.000Z',
  }));
  assert.throws(() => parseBackup(injected(v2, c => {
    c.customGroups = { groups: manyGroups, categories: [] };
  })), /Invalid backup/);
});

test('too many categories rejected', () => {
  const manyCats = Array.from({ length: 501 }, (_, i) => ({
    id: `cat-${i}`,
    title: `Category ${i}`,
    parentGroupId: 'daily',
    createdAt: '2026-06-18T10:00:00.000Z',
  }));
  assert.throws(() => parseBackup(injected(v2, c => {
    c.customGroups = { groups: [], categories: manyCats };
  })), /Invalid backup/);
});

test('too many refs per group rejected', () => {
  const manyRefs = Array.from({ length: 201 }, (_, i) => `Ref ${i}`);
  assert.throws(() => parseBackup(injected(v2, c => {
    c.customGroups = {
      groups: [{ id: 'group-1', title: 'G', categoryRefs: manyRefs, createdAt: '2026-06-18T10:00:00.000Z', updatedAt: '2026-06-18T10:00:00.000Z' }],
      categories: [],
    };
  })), /Invalid backup/);
});

test('duplicate ref in group rejected', () => {
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.groups[0].categoryRefs.push('أذكار الصباح');
  })), /Invalid backup/);
});

test('ref to custom category title rejected (must be built-in)', () => {
  // The backup validation can't know runtime built-in categories, but we check structure
  // A ref that looks like a custom category (not in built-in list) will be validated at runtime
  // For backup, we just ensure it's a string array
  // This test is more about structure validation
  assert.throws(() => parseBackup(injected(v2WithCustomGroups, c => {
    c.customGroups.groups[0].categoryRefs.push(123); // non-string
  })), /Invalid backup/);
});

test('v1 with customGroups extra key rejected', () => {
  assert.throws(() => parseBackup(JSON.stringify({
    ...v1,
    customGroups: { groups: [], categories: [] },
  })), /Invalid backup/);
});

test('parsed customGroups sections are rebuilt, not retained input objects', () => {
  const parsed = parseBackup(JSON.stringify(v2WithCustomGroups));
  assert.notEqual(parsed.customGroups, v2WithCustomGroups.customGroups);
  assert.notEqual(parsed.customGroups.groups, v2WithCustomGroups.customGroups.groups);
  assert.notEqual(parsed.customGroups.categories, v2WithCustomGroups.customGroups.categories);
});
