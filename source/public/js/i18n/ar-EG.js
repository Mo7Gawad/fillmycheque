/*
 * fillmycheque - Arabic interface text (Egypt)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/*
 * Translators: replace the values only, in Egyptian Arabic, polite and professional.
 * - Keep every key and every {placeholder}; a placeholder may move within the sentence.
 * - Give all six plural forms (#zero, #one, #two, #few, #many, #other).
 * - No HTML. Western digits (0-9) only.
 * - Keep fillmycheque, Microsoft Authenticator, DELETE and the sign ⚠ as they are.
 * - mail.* security texts must keep their exact meaning. Keep button labels short.
 */

export default Object.freeze({

  // --- Formats: durations, dates and numbers ---
  // short date with the year, e.g. "31 Jan 2025"
  'fmt.date.long': '{day} {month} {year}',
  // short date in the current year, e.g. "7 Dec"
  'fmt.date.short': '{day} {month}',
  // short duration in whole hours
  'fmt.dur.h#zero': '{count} ساعة',
  'fmt.dur.h#one': 'ساعة واحدة',
  'fmt.dur.h#two': 'ساعتين',
  'fmt.dur.h#few': '{count} ساعات',
  'fmt.dur.h#many': '{count} ساعة',
  'fmt.dur.h#other': '{count} ساعة',
  // short duration, hours and minutes: {h} and {min} are the fmt.dur.h and fmt.dur.min texts
  'fmt.dur.hMin': '{h} و{min}',
  // short duration in minutes
  'fmt.dur.min#zero': '{count} دقيقة',
  'fmt.dur.min#one': 'دقيقة واحدة',
  'fmt.dur.min#two': 'دقيقتين',
  'fmt.dur.min#few': '{count} دقايق',
  'fmt.dur.min#many': '{count} دقيقة',
  'fmt.dur.min#other': '{count} دقيقة',
  // short duration under a minute, {count} is seconds
  'fmt.dur.s#zero': '{count} ثانية',
  'fmt.dur.s#one': 'ثانية واحدة',
  'fmt.dur.s#two': 'ثانيتين',
  'fmt.dur.s#few': '{count} ثواني',
  'fmt.dur.s#many': '{count} ثانية',
  'fmt.dur.s#other': '{count} ثانية',
  // relative wait, {time} is a short duration such as "12 min"
  'fmt.in': 'بعد {time}',
  // short month names
  'fmt.month.0': 'يناير',
  'fmt.month.1': 'فبراير',
  'fmt.month.2': 'مارس',
  'fmt.month.3': 'أبريل',
  'fmt.month.4': 'مايو',
  'fmt.month.5': 'يونيو',
  'fmt.month.6': 'يوليو',
  'fmt.month.7': 'أغسطس',
  'fmt.month.8': 'سبتمبر',
  'fmt.month.9': 'أكتوبر',
  'fmt.month.10': 'نوفمبر',
  'fmt.month.11': 'ديسمبر',
  // a percentage, {n} is a whole number
  'fmt.percent': '{n}%',
  'fmt.words.days#zero': '{count} يوم',
  'fmt.words.days#one': 'يوم واحد',
  'fmt.words.days#two': 'يومين',
  'fmt.words.days#few': '{count} أيام',
  'fmt.words.days#many': '{count} يوم',
  'fmt.words.days#other': '{count} يوم',
  'fmt.words.hours#zero': '{count} ساعة',
  'fmt.words.hours#one': 'ساعة واحدة',
  'fmt.words.hours#two': 'ساعتين',
  'fmt.words.hours#few': '{count} ساعات',
  'fmt.words.hours#many': '{count} ساعة',
  'fmt.words.hours#other': '{count} ساعة',
  // {hours} and {minutes} are already worded, e.g. "1 hour 5 minutes"
  'fmt.words.hoursMinutes': '{hours} و{minutes}',
  'fmt.words.minutes#zero': '{count} دقيقة',
  'fmt.words.minutes#one': 'دقيقة واحدة',
  'fmt.words.minutes#two': 'دقيقتين',
  'fmt.words.minutes#few': '{count} دقايق',
  'fmt.words.minutes#many': '{count} دقيقة',
  'fmt.words.minutes#other': '{count} دقيقة',
  'fmt.words.underMinute': 'أقل من دقيقة',

  // --- Error and status messages ---
  // {share} is a percentage such as "85 %"
  'err.allowanceNear': 'استخدمت {share} من حد الحفظ بتاع الشهر ده. الحفظ هيقف لما الحد يخلص ويرجع تاني الشهر الجاي؛ الطباعة شغالة دايمًا.',
  'err.badCode': 'الكود ده مانفعش. شوف آخر إيميل وحاول تاني.',
  // {tries} is "2 tries left" (err.badCode.triesLeft)
  'err.badCode.tries': 'الكود ده مانفعش. {tries} للكود ده.',
  'err.badCode.triesLeft#zero': 'مفيش محاولات فاضلة',
  'err.badCode.triesLeft#one': 'فاضل محاولة واحدة',
  'err.badCode.triesLeft#two': 'فاضل محاولتين',
  'err.badCode.triesLeft#few': 'فاضل {count} محاولات',
  'err.badCode.triesLeft#many': 'فاضل {count} محاولة',
  'err.badCode.triesLeft#other': 'فاضل {count} محاولة',
  'err.badCredentials': 'الإيميل أو كلمة السر غلط.',
  'err.codeCancelled.flow': 'الكود ده اتلغى بعد محاولات كتير. ابعت كود جديد عشان تحاول تاني.',
  'err.codeCancelled.signin': 'الكود ده اتلغى بعد محاولات كتير. سجّل دخول تاني عشان يوصلك كود جديد.',
  'err.codeExpired': 'الكود ده انتهت صلاحيته. الكود صالح لمدة 5 دقايق بس.',
  'err.flowExpired.flow': 'الوقت بتاع الخطوة دي خلص. اكتب إيميلك تاني عشان يوصلك كود جديد.',
  'err.flowExpired.signin': 'وقت تسجيل الدخول خلص. اكتب كلمة السر تاني عشان يوصلك كود جديد.',
  'err.invalidInput': 'في بيانات مش صحيحة. راجعها وحاول تاني.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.flow': 'حسابك اتقفل لمدة {wait} بعد محاولات غلط كتير. بعتنالك إيميل تحذير. مش انت؟ الإيميل بيشرح إزاي تغيّر كلمة السر.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.signin': 'تسجيل الدخول اتقفل لمدة {wait} بعد محاولات غلط كتير. بعتنالك إيميل تحذير. مش انت؟ الإيميل بيشرح إزاي تغيّر كلمة السر.',
  'err.mailUnavailable': 'مقدرناش نبعت الإيميل دلوقتي. حاول تاني بعد كام دقيقة.',
  'err.notConfigured': 'الخدمة لسه ما اتجهزتش. حاول تاني بعدين.',
  'err.offline': 'انت مش متصل بالإنترنت. اتأكد من الاتصال وحاول تاني.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.flow': 'محاولات غلط كتير. حاول تاني بعد {wait}.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.signin': 'محاولات غلط كتير. تسجيل الدخول متوقف لمدة {wait}.',
  'err.rateLimited': 'طلبات كتير في وقت قصير. استنى {wait} من فضلك وحاول تاني.',
  'err.rateLimited.month': 'استخدمت حد الحفظ الشهري لحسابك. الحفظ هيرجع بعد {wait}. الطباعة لسه شغالة.',
  'err.rateLimited.month.save': 'استخدمت حد الحفظ الشهري لحسابك. الحفظ هيرجع بعد {wait}. الطباعة لسه شغالة. تعديلاتك لسه موجودة ومحفوظة على الجهاز ده.',
  'err.rateLimited.save': 'طلبات كتير في وقت قصير. استنى {wait} من فضلك وحاول تاني. تعديلاتك لسه موجودة ومحفوظة على الجهاز ده.',
  'err.resendWait': 'اتبعت كود من شوية. تقدر تطلب كود جديد بعد {wait}.',
  'err.server': 'حصلت مشكلة عندنا. حاول تاني بعد دقيقة.',
  'err.servicePaused': 'الحفظ متوقف لحد الشهر الجاي (وصلنا للحد المجاني). الطباعة لسه شغالة وتعديلاتك محفوظة على الجهاز ده.',
  'err.signedOut': 'اتسجّل خروجك. سجّل دخول تاني عشان تحفظ القوالب. اللي كتبته لسه موجود.',
  'err.tooManyCodes': 'طلبت أكواد كتير. حاول تاني بعد {wait}.',
  'err.weakPassword': 'كلمة السر دي مش مطابقة للشروط اللي تحت.',

  // --- Field validation ---
  'field.code': 'اكتب الكود اللي من 6 أرقام اللي في الإيميل.',
  'field.email': 'اكتب إيميل صحيح.',
  'field.name': 'اكتب اسمك (لحد 60 حرف).',
  'field.note': 'الملاحظة ممكن تكون لحد 140 حرف.',
  'field.password': 'اكتب كلمة السر.',

  // --- Common words and buttons ---
  // button
  'common.cancel': 'إلغاء',
  // button
  'common.continue': 'متابعة',
  // a button held during a wait, e.g. "Sign in (in 14:32)"; {wait} is "in 14:32"
  'common.heldButton': '{label} ({wait})',
  'common.loading': 'جاري التحميل…',
  // button
  'common.ok': 'تمام',
  'common.optional': '(اختياري)',
  // button
  'common.save': 'حفظ',
  // short confirmation after saving
  'common.saved': 'اتحفظ',
  // button
  'common.tryAgain': 'حاول تاني',

  // --- Passwords ---
  // button that hides the typed password again
  'auth.password.hide': 'إخفاء',
  'auth.password.level.0': 'ضعيفة',
  'auth.password.level.1': 'ضعيفة',
  'auth.password.level.2': 'مقبولة',
  'auth.password.level.3': 'كويسة',
  'auth.password.level.4': 'قوية',
  'auth.password.match': 'كلمتين السر متطابقين',
  // screen reader note after a rule that is met
  'auth.password.met': '(متحقق)',
  'auth.password.noMatch': 'كلمتين السر لسه مش متطابقين',
  // screen reader note after a rule that is not met
  'auth.password.notMet': '(مش متحقق)',
  'auth.password.ruleEmailName': 'فيها اسم الإيميل بتاعك',
  // {min} is the minimum length, {n} the number of characters typed
  'auth.password.ruleLength': '{min} حروف على الأقل ({n})',
  'auth.password.ruleNoEmailName': 'مافيهاش اسم الإيميل بتاعك',
  'auth.password.ruleNotCommon': 'مش كلمة سر منتشرة',
  // button that shows the typed password
  'auth.password.show': 'إظهار',
  // {level} is Weak, Fair, Good or Strong
  'auth.password.strength': 'القوة: {level}',
  'auth.password.strengthNone': 'القوة: -',
  // read by screen readers after Show/Hide
  'auth.password.toggleSuffix': 'كلمة السر',

  // --- Email code step (sign-in, set-up, reset) ---
  'auth.code.cancelled': 'الكود اتلغى.',
  // screen reader name of the other boxes
  'auth.code.digit': 'رقم {n} من {total}',
  'auth.code.expired': 'الكود انتهت صلاحيته.',
  // {time} is a countdown such as 4:12
  'auth.code.expiresIn': 'الكود هينتهي بعد {time}',
  // screen reader name of the first box; {label} is the field label, {total} is 6
  'auth.code.firstDigit': '{label}، رقم 1 من {total}',
  // label of the six code boxes
  'auth.code.label': 'كود من 6 أرقام',
  'auth.code.newSent': 'كود جديد في الطريق. ممكن ياخد دقيقة؛ بص في الـ Spam كمان.',
  'auth.code.resend': 'إعادة إرسال الكود',
  // {time} is a countdown such as 0:45
  'auth.code.resendIn': 'إعادة إرسال الكود بعد {time}',

  // --- Times and devices ---
  // shown when the server could not tell the browser or system
  'device.unknown': 'جهاز غير معروف',
  // {date} is a short date, {time} a clock time, e.g. "7 Dec, 14:32"
  'time.dateTime': '{date}، {time}',
  // {day} is a short date, {time} a clock time
  'time.dayTime': '{day} {time}',
  // a sign-in that is happening now
  'time.now': 'دلوقتي',
  // {time} is a clock time such as 08:10
  'time.today': 'النهارده {time}',
  'time.todayCap': 'النهارده',
  // {time} is a clock time such as 18:20
  'time.yesterday': 'امبارح {time}',
  'time.yesterdayCap': 'امبارح',

  // --- Profile pages (shared by users and the admin) ---
  // label of the name field
  'profile.name': 'الاسم',
  'profile.noSignins': 'مفيش عمليات تسجيل دخول تتعرض.',
  // after the password heading, {date} is a short date
  'profile.passwordChanged': 'آخر تغيير {date}',
  // badge next to the current device in the sign-in list
  'profile.thisDevice': 'الجهاز ده',

  // --- Language switcher ---
  // label of the language select (read by screen readers)
  'lang.label': 'اللغة',

  // --- Page titles (browser tab) ---
  'title.admin': 'المسؤول · fillmycheque',
  'title.adminSetup': 'إعداد حساب المسؤول · fillmycheque',
  'title.adminSignin': 'دخول المسؤول · fillmycheque',
  'title.app': 'اطبع شيك · fillmycheque',
  'title.notFound': 'الصفحة مش موجودة · fillmycheque',
  'title.request': 'طلب صلاحية دخول · fillmycheque',
  'title.reset': 'نسيت كلمة السر · fillmycheque',
  'title.setup': 'اعمل كلمة السر بتاعتك · fillmycheque',
  'title.signin': 'تسجيل الدخول · fillmycheque',

  // --- Sign-in, request access, set-up and reset pages ---
  // link or button back to the sign-in page
  'auth.backToSignin': 'الرجوع لتسجيل الدخول',
  'auth.code.checkEmail': 'شوف الإيميل بتاعك',
  // link back to the email step
  'auth.code.differentEmail': 'استخدم إيميل تاني',
  // button
  'auth.code.sendNew': 'ابعت كود جديد',
  // button
  'auth.code.verify': 'تأكيد',
  'auth.confirmPassword': 'تأكيد كلمة السر',
  // label of the email field
  'auth.email': 'الإيميل',
  'auth.newPassword': 'كلمة السر الجديدة',
  'auth.passwordLead': 'تقدر تستخدم جمل طويلة ومسافات (لحد 128 حرف).',
  'auth.passwordsDiffer': 'كلمتين السر مش متطابقين. اكتب نفس كلمة السر في الخانتين.',
  'auth.request.doneNote': 'غالبًا في خلال يوم. مش محتاج تبعته تاني.',
  // {email} is the address the person typed
  'auth.request.doneText': 'لو الطلب اتوافق عليه، هيوصلك إيميل على {email} فيه لينك تعمل بيه كلمة السر.',
  'auth.request.doneTitle': 'طلبك اتبعت للمسؤول',
  'auth.request.lead': 'صاحب الخدمة بيوافق على كل شخص بنفسه.',
  'auth.request.name': 'اسمك',
  'auth.request.note': 'ملاحظة قصيرة للمسؤول',
  // button
  'auth.request.submit': 'ابعت الطلب',
  'auth.request.title': 'طلب صلاحية دخول',
  // {email} is the address the person typed
  'auth.reset.codeSent': 'لو في حساب بالإيميل {email}، بعتنا كود من 6 أرقام.',
  'auth.reset.continue': 'كمّل على fillmycheque',
  'auth.reset.doneText': 'اتسجّل الخروج من الأجهزة التانية. بعتنالك إيميل تأكيد.',
  'auth.reset.doneTitle': 'كلمة السر اتغيرت',
  'auth.reset.lead': 'اكتب إيميلك وهنبعتلك كود من 6 أرقام عشان تختار كلمة سر جديدة.',
  'auth.reset.passwordLead': 'الحفظ هيسجّل خروجك من أجهزتك التانية.',
  'auth.reset.passwordTitle': 'اختار كلمة سر جديدة',
  // button
  'auth.reset.save': 'احفظ كلمة السر الجديدة',
  'auth.reset.step1': '1 · الإيميل',
  'auth.reset.step2': '2 · الكود',
  'auth.reset.step3': '3 · كلمة السر الجديدة',
  'auth.reset.step4': '4 · تم',
  'auth.reset.title': 'نسيت كلمة السر',
  // button
  'auth.saveAndSignin': 'احفظ وادخل',
  // button
  'auth.sendCode': 'ابعت الكود',
  // {link} is the "Forgot password" link
  'auth.setup.already': 'عملت كلمة سر قبل كده؟ {link}',
  // {email} is the address the person typed
  'auth.setup.codeSent': 'لو {email} متوافق عليه ومالوش كلمة سر لسه، بعتنا كود من 6 أرقام.',
  'auth.setup.codeTitle': 'اكتب الكود',
  'auth.setup.forgotLink': 'نسيت كلمة السر',
  'auth.setup.lead': 'طلبك اتوافق عليه. اكتب إيميلك عشان يوصلك كود.',
  'auth.setup.passwordTitle': 'اختار كلمة سر',
  'auth.setup.title': 'اعمل كلمة السر بتاعتك',
  // {email} is the masked address, e.g. a•••@example.com
  'auth.signin.codeSent': 'بعتنا كود من 6 أرقام على {email}. ممكن ياخد دقيقة؛ بص في الـ Spam كمان.',
  'auth.signin.forgot': 'نسيت كلمة السر؟',
  'auth.signin.lead': 'ادخل بالإيميل وكلمة السر. بعدها هنبعتلك كود من 6 أرقام على الإيميل.',
  // {link} is the "Request access" link
  'auth.signin.newHere': 'أول مرة هنا؟ {link}',
  'auth.signin.notice.deleted': 'حسابك وكل بياناته اتمسحوا. صورك والمسودات اللي على الجهاز ده اتمسحت كمان.',
  'auth.signin.notice.loggedOutAll': 'اتسجّل خروجك من كل الأجهزة.',
  'auth.signin.password': 'كلمة السر',
  'auth.signin.privacy': 'اسم المستفيد والمبلغ والتاريخ اللي بتكتبهم عمرهم ما بيخرجوا من جهازك.',
  'auth.signin.requestAccess': 'اطلب صلاحية دخول',
  // button
  'auth.signin.submit': 'تسجيل الدخول',
  // button
  'auth.signin.verify': 'أكّد وادخل',
  // step indicator, e.g. "Step 1 of 2"
  'auth.step': 'خطوة {n} من {total}',
  // stands in for the address until the page fills it in
  'auth.thisEmail': 'الإيميل ده',

  // --- Page not found ---
  'notFound.signin': 'روح لتسجيل الدخول',
  'notFound.text': 'الصفحة اللي طلبتها مش موجودة أو اتنقلت.',
  'notFound.title': 'الصفحة مش موجودة',

  // --- Admin messages ---
  // {share} is a percentage such as "85 %"
  'admin.err.allowanceNear': 'تعديلات الدعم استخدمت {share} من حد الحفظ بتاع المسؤول للشهر ده. الحفظ بتاع المستخدمين نفسهم مش متأثر.',
  // {tip} is the clock tip
  'admin.err.badCode': 'الكود ده مانفعش. {tip}',
  'admin.err.badCode.setup': 'الكود ده مانفعش. اتأكد إن الوقت في الموبايل مضبوط أوتوماتيك.',
  // {tries} is "2 tries left", {tip} the clock tip
  'admin.err.badCode.tries': 'الكود ده مانفعش. {tries} قبل قفل لمدة 15 دقيقة. {tip}',
  'admin.err.badCredentials.forgot': 'البيانات دي مانفعتش. راجع الإيميل وكود تطبيق المصادقة وكود الاسترداد.',
  'admin.err.badCredentials.setup': 'رمز الإعداد أو إيميل المسؤول غلط.',
  'admin.err.badPassword': 'كلمة السر الحالية غلط.',
  'admin.err.clockTip': 'نصيحة: اتأكد إن ساعة الموبايل مضبوطة أوتوماتيك.',
  'admin.err.confirmMismatch': 'الإيميل اللي كتبته مش مطابق لإيميل المستخدم ده.',
  'admin.err.confirmRequired': 'علّم على «فاهم إن النسخة الحالية بتاعته هتتستبدل» عشان تكتب فوقها.',
  'admin.err.conflict': 'المستخدم حفظ القالب ده في نفس الوقت. اعمل إعادة تحميل عشان تشوف نسخته، وبعدين اعمل التعديل بتاعك تاني.',
  'admin.err.editNotAllowed': 'المستخدم مش سامح للمسؤول يعدّل الأماكن والمقاسات.',
  'admin.err.emailTaken': 'الإيميل ده عليه حساب أو طلب بالفعل.',
  'admin.err.flowExpired': 'وقت تسجيل الدخول خلص. اكتب كلمة السر تاني.',
  'admin.err.flowExpired.forgot': 'الوقت بتاع الخطوة دي خلص. ابدأ استعادة كلمة السر من الأول.',
  'admin.err.flowExpired.setup': 'الوقت بتاع خطوة الإعداد دي خلص. ابدأ تاني من رمز الإعداد.',
  'admin.err.invalidPhoto': 'مقدرناش نقرا الصورة دي. استخدم JPG أو PNG؛ هتتصغّر لـ 400 KB.',
  'admin.err.invalidState': 'المستخدم ده اتغيّر في نفس الوقت (يمكن من تاب تاني). القايمة اتحدّثت.',
  // {wait} is a short duration
  'admin.err.locked': 'تسجيل الدخول اتقفل لمدة {wait} بعد محاولات غلط كتير.',
  'admin.err.nameTaken': 'المستخدم عنده قالب بنفس الاسم ده.',
  'admin.err.notFound': 'العنصر ده مبقاش موجود. القايمة اتحدّثت.',
  'admin.err.photoNotAllowed': 'المستخدم مش سامح للمسؤول يشوف أو يغيّر صورة الشيك.',
  'admin.err.photoNotOnline': 'المستخدم محتفظ بالصورة دي على جهازه بس، فمفيش نسخة في الحساب تتغيّر.',
  // {wait} is a wait in words
  'admin.err.rateLimited.kept': 'طلبات كتير في وقت قصير. استنى {wait} من فضلك وحاول تاني. اللي كتبته لسه موجود.',
  // {wait} is a wait in words
  'admin.err.rateLimited.month': 'تعديلات الدعم استخدمت حد الحفظ بتاع المسؤول للشهر ده. هيرجع بعد {wait}. تعديلاتك لسه في المحرر؛ مفيش حاجة اتغيرت عند المستخدم.',
  'admin.err.servicePaused': 'الحفظ متوقف لحد الشهر الجاي لأن حد التخزين الشهري قرّب يخلص. تعديلاتك لسه في المحرر؛ مفيش حاجة اتغيرت عند المستخدم.',
  'admin.err.setupClosed': 'الإعداد مقفول. حساب المسؤول متجهّز بالفعل.',
  'admin.err.signedOut': 'اتسجّل خروجك. سجّل دخول تاني عشان تكمّل.',
  'admin.err.stepupCancelled': 'اتلغى. مفيش حاجة اتغيرت.',
  'admin.err.stepupRequired': 'ده محتاج كود جديد من Microsoft Authenticator.',
  'admin.err.supportNotStarted': 'وضع الدعم خلص. افتح قوالب المستخدم تاني من المستخدمين.',
  'admin.err.templateLimit': 'المستخدم عنده 20 قالب بالفعل. اكتب فوق واحد منهم بدل ما تحفظ نسخة جديدة.',
  'admin.err.tooLarge': 'الصورة دي كبيرة حتى بعد التصغير. اختار صورة تانية.',
  'admin.err.userLimit': 'وصلت للحد الأقصى للمستخدمين. امسح حساب قبل ما تضيف حساب تاني.',
  'admin.field.code': 'اكتب الكود اللي من 6 أرقام من Microsoft Authenticator.',
  'admin.field.email': 'اكتب إيميل صحيح.',
  'admin.field.fields': 'مكان من الأماكن برّه الحدود المسموحة.',
  'admin.field.name': 'اكتب اسم (لحد 60 حرف).',
  'admin.field.newEmail': 'اكتب إيميل جديد صحيح ومختلف عن الحالي.',
  'admin.field.note': 'الملاحظة ممكن تكون لحد 200 حرف.',
  'admin.field.nudge': 'الإزاحة لازم تكون بين -20 و20 مم.',
  'admin.field.password': 'اكتب كلمة السر.',
  'admin.field.recoveryCode': 'اكتب كود استرداد بالشكل XXXX-XXXX.',
  'admin.field.token': 'اكتب رمز الإعداد.',

  // --- Admin recovery codes ---
  'admin.codes.copied': 'اتنسخت. حطها في مدير كلمات السر بتاعك.',
  // button
  'admin.codes.copy': 'نسخ',
  'admin.codes.copyFailed': 'مقدرناش ننسخ هنا. استخدم «تنزيل .txt» أو «طباعة» بدل كده.',
  // button
  'admin.codes.download': 'تنزيل .txt',
  'admin.codes.downloadLink': 'تنزيل',
  // {file} is the file name
  'admin.codes.downloaded': 'اتنزّل {file}. حطه في مكان آمن.',
  'admin.codes.eachOnce': 'كل كود بيشتغل مرة واحدة.',
  // {date} is yyyy-mm-dd
  'admin.codes.fileCreated': 'اتعمل في {date}',
  'admin.codes.fileLine1': 'كل كود بيشتغل مرة واحدة بس. خلّي الملف ده في مكان آمن وخاص.',
  'admin.codes.fileLine2': 'استخدم كود عشان تدخل لما الموبايل ما يكونش معاك، أو مع',
  'admin.codes.fileLine3': 'كود من تطبيق المصادقة عشان تغيّر كلمة سر المسؤول.',
  // first line of the downloaded file
  'admin.codes.fileTitle': 'fillmycheque - أكواد الاسترداد للمسؤول',
  // {n} codes left of {total}
  'admin.codes.left': 'اتستخدم كود استرداد. فاضل معاك {n} من {total}.',
  // {n} codes left of {total}, 3 or fewer
  'admin.codes.leftLow': 'اتستخدم كود استرداد. فاضل معاك {n} من {total}. اعمل أكواد جديدة من البروفايل قريب.',
  'admin.codes.listLabel': 'أكواد الاسترداد',
  'admin.codes.oldGone': 'أكوادك القديمة مبقتش شغالة.',
  'admin.codes.once': 'بتظهر مرة واحدة بس.',
  // button
  'admin.codes.print': 'طباعة',
  'admin.codes.printTitle': 'fillmycheque - أكواد الاسترداد للمسؤول. كل كود بيشتغل مرة واحدة. خلّي الصفحة دي في مكان آمن.',
  'admin.codes.saved': 'حفظتهم في مكان آمن',

  // --- Admin sign-in and console ---
  'admin.audit.action': 'الإجراء',
  'admin.audit.allUsers': 'كل المستخدمين',
  'admin.audit.caption': 'أحداث السجل',
  // button
  'admin.audit.clear': 'امسح الفلاتر',
  'admin.audit.details': 'التفاصيل',
  'admin.audit.filters': 'الفلاتر',
  'admin.audit.lead': 'كل إجراءات المسؤول وعمليات الدخول، الأحدث الأول. للقراءة بس؛ مفيش هنا أي أكواد أو كلمات سر أو بيانات شيكات.',
  // pager button, newer entries
  'admin.audit.newer': 'الأحدث',
  // pager button, older entries
  'admin.audit.older': 'الأقدم',
  'admin.audit.template': 'القالب',
  'admin.audit.time': 'الوقت',
  'admin.audit.title': 'سجل العمليات',
  'admin.audit.user': 'المستخدم',
  // {admin} is the "Admin" tag
  'admin.brand': 'fillmycheque {admin}',
  // label of the code boxes
  'admin.codeFromApp': 'كود من 6 أرقام من Microsoft Authenticator',
  'admin.confirmNewPassword': 'تأكيد كلمة السر الجديدة',
  'admin.email': 'إيميل المسؤول',
  'admin.forgot.codeLabel': 'كود Microsoft Authenticator',
  'admin.forgot.lead': 'مش هنستخدم إيميل. أثبت إنه انت بالاتنين دول:',
  'admin.forgot.note': 'كود الاسترداد ده هيتستهلك؛ والجلسات التانية هيتسجّل خروجها.',
  'admin.forgot.recovery': 'كود استرداد واحد',
  // button
  'admin.forgot.submit': 'كمّل لكلمة السر الجديدة',
  'admin.forgot.title': 'المسؤول · نسيت كلمة السر',
  'admin.loggedOut': 'اتسجّل خروجك.',
  // button
  'admin.logout': 'تسجيل الخروج',
  'admin.meters.label': 'الاستخدام',
  'admin.nav.analytics': 'الإحصائيات',
  'admin.nav.audit': 'سجل العمليات',
  'admin.nav.label': 'المسؤول',
  'admin.nav.profile': 'البروفايل',
  'admin.nav.users': 'المستخدمين',
  'admin.nav.workspace': 'شيكاتي',
  // read by screen readers after "My cheques"
  'admin.nav.workspaceNote': '(بيفتح صفحة الطباعة)',
  'admin.newpw.lead': 'هتدخل على الجهاز ده. جلسات المسؤول التانية هيتسجّل خروجها.',
  'admin.newpw.title': 'اختار كلمة سر جديدة للمسؤول',
  'admin.passwordReset': 'كلمة السر اتغيرت. الجلسات التانية اتسجّل خروجها.',
  'admin.passwordsDiffer': 'كلمتين السر مش متطابقين.',
  'admin.profile.openFailed': 'مقدرناش نفتح البروفايل دلوقتي. اعمل إعادة تحميل للصفحة وحاول تاني.',
  'admin.session.endAlert': 'جلسة المسؤول هتخلص قريب (الحد 4 ساعات).',
  // {time} is the time left
  'admin.session.endWarn': 'جلسة المسؤول هتخلص بعد {time} (الحد 4 ساعات). خلّص اللي بتعمله؛ هتحتاج تسجّل دخول تاني.',
  // {time} is the time left, e.g. "3 h 12 min"
  'admin.session.endsIn': 'الجلسة هتخلص بعد {time}',
  'admin.session.idleAlert': 'هيتسجّل خروجك قريب لأن مفيش أي نشاط من فترة.',
  // {time} is the time left
  'admin.session.idleWarn': 'هيتسجّل خروجك بعد {time} لأن مفيش أي نشاط من فترة.',
  'admin.session.underMinute': 'أقل من دقيقة',
  // keep “fillmycheque · admin” as it is: it is the name shown in the app
  'admin.signin.codeLead': 'افتح التطبيق ودوّر على “fillmycheque · admin”. الأكواد بتتغير كل 30 ثانية.',
  'admin.signin.codeTitle': 'اكتب الكود اللي من 6 أرقام من Microsoft Authenticator',
  'admin.signin.lead': 'ادخل بإيميل المسؤول وكلمة السر، وبعدها كود من Microsoft Authenticator.',
  'admin.signin.recoveryCode': 'كود الاسترداد',
  'admin.signin.recoveryLead': 'اكتب كود من أكواد الاسترداد اللي حفظتها وقت إعداد تطبيق المصادقة.',
  'admin.signin.recoveryTitle': 'استخدم كود استرداد',
  'admin.signin.recoveryWarn': 'كل كود استرداد بيشتغل مرة واحدة. بعد ما تدخل هتشوف فاضل كام من الـ 10؛ غيّر تطبيق المصادقة أو اعمل أكواد جديدة من البروفايل.',
  'admin.signin.sessionNote': 'جلسات المسؤول بتخلص بعد 4 ساعات، أو بعد 30 دقيقة من غير نشاط.',
  // button
  'admin.signin.submit': 'ادخل كمسؤول',
  'admin.signin.useCode': 'استخدم كود تطبيق المصادقة بدل كده',
  'admin.signin.useRecovery': 'الموبايل مش معاك؟ استخدم كود استرداد بدل كده',
  'admin.skip': 'روح للمحتوى',
  // button
  'admin.staySignedIn': 'خليني مسجّل',
  'admin.stepup.action.approve': 'الموافقة',
  'admin.stepup.action.block': 'الحظر',
  'admin.stepup.action.email': 'تغيير الإيميل',
  'admin.stepup.action.invite': 'دعوة حد',
  'admin.stepup.action.other': 'الإجراء ده',
  'admin.stepup.action.remove': 'حذف مستخدم',
  'admin.stepup.action.support': 'فتح وضع الدعم',
  'admin.stepup.action.unblock': 'فك الحظر',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.text': '{action} محتاج كود جديد من Microsoft Authenticator.',
  // {action} is one of the admin.stepup.action texts, {min} is a short duration such as "23 min"
  'admin.stepup.textAge': '{action} محتاج كود جديد من Microsoft Authenticator (آخر كود كان من {min}).',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.textUnderMinute': '{action} محتاج كود جديد من Microsoft Authenticator (آخر كود كان من أقل من دقيقة).',
  'admin.stepup.title': 'أكّد إنه انت',
  'admin.stepup.tryLater': 'ألغي وحاول تاني بعدين.',
  'admin.support.bannerLabel': 'وضع الدعم',
  // tag after the brand name
  'admin.tag': 'المسؤول',
  // button
  'admin.users.inviteButton': '+ دعوة بالإيميل',
  'admin.users.tabsLabel': 'قوايم المستخدمين',
  'admin.users.title': 'المستخدمين',
  // screen reader name of the logo link
  'admin.wordmarkLabel': 'fillmycheque للمسؤول، المستخدمين',

  // --- Admin setup page ---
  'adminSetup.account': 'الحساب',
  'adminSetup.backToQr': 'الرجوع لكود الـ QR',
  'adminSetup.before': 'قبل ما تبدأ',
  // {admin} is the "Admin" tag
  'adminSetup.brand': 'إعداد fillmycheque {admin}',
  'adminSetup.checking': 'جاري التحقق من الإعداد…',
  'adminSetup.closedText': 'حساب المسؤول متجهّز بالفعل، أو مفيش رمز إعداد متضبط.',
  'adminSetup.closedTitle': 'الإعداد مقفول.',
  'adminSetup.codesTitle': 'احفظ أكواد الاسترداد بتاعتك',
  // button
  'adminSetup.confirm': 'تأكيد',
  'adminSetup.confirmLead': 'اكتب الكود اللي من 6 أرقام اللي ظاهر في التطبيق دلوقتي.',
  'adminSetup.confirmTitle': 'اتأكد إنه شغال',
  'adminSetup.emailHint': 'الإيميل المتسجّل كـ ADMIN_EMAIL في إعدادات السيرفر.',
  // button
  'adminSetup.finish': 'إنهاء',
  'adminSetup.goSignin': 'روح لدخول المسؤول',
  'adminSetup.key': 'المفتاح',
  'adminSetup.lead': 'إعداد لمرة واحدة لحساب المسؤول باستخدام Microsoft Authenticator. خلّي الموبايل جنبك.',
  'adminSetup.manualToggle': 'مش عارف تعمل سكان؟ اكتب الكود بإيدك',
  'adminSetup.newPassword': 'كلمة سر المسؤول الجديدة',
  'adminSetup.qrLabel': 'كود QR لإضافة fillmycheque admin على Microsoft Authenticator',
  // {app} is "Microsoft Authenticator"
  'adminSetup.scan1': 'افتح {app}',
  // {plus} is the + button, {other} the menu entry
  'adminSetup.scan2': 'دوس على {plus} ← {other}',
  'adminSetup.scan3': 'اعمل سكان لكود الـ QR ده',
  // button
  'adminSetup.scanNext': 'ضفته – التالي',
  // menu entry in the authenticator app; use the wording the app shows in this language
  'adminSetup.scanOther': 'حساب آخر (Google، Facebook، إلخ)',
  'adminSetup.scanTitle': 'ضيف الموقع ده على التطبيق',
  'adminSetup.timeBased': 'حسب الوقت',
  'adminSetup.token': 'رمز الإعداد',
  'adminSetup.type': 'النوع',
  'adminSetup.wrongTip': 'غلط؟ اتأكد إن الوقت في الموبايل مضبوط أوتوماتيك.',

  // --- Admin usage meters ---
  'admin.meters.emails': 'الإيميلات النهارده',
  // {limit} emails a day, {reserve} kept for codes
  'admin.meters.emailsNote': 'لما توصل {limit}، الإيميلات بتقف لحد بكرة. آخر {reserve} محجوزين لأكواد دخول المستخدمين.',
  'admin.meters.emailsUnknown': 'خدمة الإيميل مارديتش، فعدد النهارده مش معروف.',
  'admin.meters.full': 'وصلت للحد',
  // {used} of {limit}, e.g. "12 / 100"
  'admin.meters.ofLimit': '{used} / {limit}',
  // {used} of {limit}, approximately
  'admin.meters.ofLimitApprox': '{used} / {limit} (تقريبًا)',
  'admin.meters.over': '(أكتر من 80%)',
  // a count of an unknown value
  'admin.meters.unknown': 'مش معروف',
  'admin.meters.writes': 'عمليات الكتابة على Blob الشهر ده',
  // {limit} writes a month
  'admin.meters.writesNote': 'لما توصل {limit}، الحفظ بيقف لحد الشهر الجاي (من غير فاتورة). الطباعة لسه شغالة.',

  // --- Admin users ---
  // button
  'admin.users.approve': 'موافقة',
  'admin.users.approved': 'تمت الموافقة على {email}. بعتناله إيميل فيه لينك يعمل بيه كلمة السر.',
  'admin.users.approvedNoMail': 'تمت الموافقة على {email}، بس الإيميل اللي فيه لينك الإعداد مااتبعتش. اطلب منه يفتح الموقع ويختار «إعداد».',
  'admin.users.aria.approve': 'موافقة على {email}',
  'admin.users.aria.block': 'حظر {email}',
  'admin.users.aria.changeEmail': 'تغيير إيميل {email}',
  'admin.users.aria.open': 'فتح قوالب {email}',
  'admin.users.aria.reject': 'رفض {email}',
  'admin.users.aria.remove': 'حذف {email}',
  'admin.users.aria.unblock': 'فك حظر {email}',
  'admin.users.aria.view': 'عرض قوالب {email}',
  // button
  'admin.users.block': 'حظر',
  'admin.users.blockActive': 'هيتسجّل خروجه من كل الأجهزة فورًا ومش هيقدر يدخل لحد ما تفك الحظر. قوالبه هتفضل محفوظة.',
  'admin.users.blockPending': 'طلبه هيتنقل للمحظورين ومش هيقدر يطلب تاني بالإيميل ده لحد ما تفك الحظر. زي أي طلب، بيتمسح بعد 30 يوم من تقديمه.',
  'admin.users.blockTitle': 'حظر {email}؟',
  'admin.users.blocked': 'تم حظر {email}.',
  'admin.users.caption.active': 'المستخدمين النشطين',
  'admin.users.caption.blocked': 'المستخدمين المحظورين',
  'admin.users.caption.pending': 'المستخدمين في الانتظار',
  'admin.users.changeEmail': 'تغيير الإيميل',
  // button
  'admin.users.changeEmailMenu': 'تغيير الإيميل…',
  'admin.users.changeEmailNote': 'هيتسجّل خروجه من كل الأجهزة، والإيميلين هيوصلهم إيميل بالتغيير. هيدخل بالإيميل الجديد وكلمة السر الحالية.',
  'admin.users.col.actions': 'الإجراءات',
  'admin.users.col.email': 'الإيميل',
  'admin.users.col.lastSignin': 'آخر دخول',
  'admin.users.col.name': 'الاسم',
  'admin.users.col.note': 'ملاحظة',
  'admin.users.col.perms': 'بيسمح للمسؤول…',
  'admin.users.col.requested': 'تاريخ الطلب',
  'admin.users.col.templates': 'القوالب',
  'admin.users.currentEmail': 'الإيميل الحالي: {email}',
  'admin.users.emailChanged': 'الإيميل اتغيّر من {from} لـ {to}.',
  'admin.users.empty.active': 'مفيش مستخدمين نشطين لسه. وافق على طلب أو ادعي حد بالإيميل.',
  'admin.users.empty.blocked': 'مفيش حد محظور.',
  'admin.users.empty.pending': 'مفيش طلبات مستنية. طلبات الدخول الجديدة بتظهر هنا.',
  // label of the select that chooses the language of the invitation email
  'admin.users.inviteLang': 'لغة الإيميل',
  'admin.users.inviteNote': 'حسابه هيبقى نشط على طول. هنبعتله إيميل فيه لينك يعمل بيه كلمة السر.',
  // button
  'admin.users.inviteSubmit': 'ابعت الدعوة',
  'admin.users.inviteTitle': 'دعوة بالإيميل',
  'admin.users.invited': 'الدعوة اتبعتت لـ {email}.',
  'admin.users.invitedNoMail': 'الحساب اتعمل لـ {email}، بس إيميل الدعوة مااتبعتش. اطلب منه يفتح الموقع ويختار «إعداد».',
  'admin.users.newEmail': 'الإيميل الجديد',
  // button
  'admin.users.openTemplates': 'افتح القوالب',
  'admin.users.perm.canEdit': 'يقدر يعدّل الأماكن والمقاسات',
  'admin.users.perm.canPhoto': 'يقدر يشوف ويغيّر الصورة',
  'admin.users.perm.cannotEdit': 'مايقدرش يعدّل الأماكن والمقاسات',
  'admin.users.perm.cannotPhoto': 'مايقدرش يشوف الصورة',
  // short, after ✓ or ✕
  'admin.users.perm.edit': 'تعديل',
  // short, after ✓ or ✕
  'admin.users.perm.photo': 'صورة',
  // {edit} and {photo} are the two permission sentences
  'admin.users.perm.spoken': '{edit}، {photo}',
  // button
  'admin.users.reject': 'رفض',
  // button
  'admin.users.rejectConfirm': 'رفض الطلب',
  'admin.users.rejectText': 'الطلب اللي من {email} هيتمسح. مش هيتبعت أي إيميل.',
  'admin.users.rejectTitle': 'ترفض الطلب ده؟',
  'admin.users.rejected': 'تم رفض الطلب اللي من {email}.',
  // button
  'admin.users.removeMenu': 'حذف…',
  // button
  'admin.users.removeSubmit': 'احذف المستخدم وكل بياناته',
  'admin.users.removeTitle': 'حذف {email}؟',
  'admin.users.removeType': 'اكتب إيميله للتأكيد',
  'admin.users.removeTypeHint': 'اكتب: {email}',
  'admin.users.removeWarn': 'كل بياناته هتتمسح: الحساب، وكل القوالب، والصور المحفوظة في الحساب، وقايمة النشاط. مش هينفع ترجع في ده.',
  'admin.users.removed': 'تم حذف {email} وكل بياناته.',
  'admin.users.tab.active': 'النشطين',
  'admin.users.tab.blocked': 'المحظورين',
  'admin.users.tab.pending': 'في الانتظار',
  // tab name with its count, e.g. "Pending (2)"
  'admin.users.tabLabel': '{name} ({count})',
  // button
  'admin.users.unblock': 'فك الحظر',
  'admin.users.unblocked': 'تم فك حظر {email}. يقدر يدخل تاني.',
  'admin.users.unblockedPending': 'تم فك حظر {email}. طلبه رجع لقايمة الانتظار عشان توافق عليه أو ترفضه.',
  // button
  'admin.users.viewOnly': 'عرض بس',

  // --- Stored audit and activity details ---
  'detail.accessRestored': 'الصلاحية رجعت',
  'detail.accountDeleted': 'الحساب وكل بياناته اتمسحوا',
  'detail.addedFrom': 'اتضاف كقالب جديد من «{name}»: {changes}',
  'detail.adminSetUp': 'حساب المسؤول اتجهّز بتطبيق مصادقة',
  // automatic text size
  'detail.auto': 'تلقائي',
  // a field and the axis X or Y, e.g. "Date X"
  'detail.axis': '{field} {axis}',
  // one position change, e.g. "Date X 12 → 13"
  'detail.change': '{what} {from} ← {to}',
  'detail.changedOnProfile': 'اتغيّر من صفحة البروفايل',
  'detail.deletedByOwner': 'صاحب الحساب مسحه',
  'detail.digest': 'الملخص اليومي اتبعت: {count} في الانتظار، {newCount} جديد',
  'detail.field.date': 'التاريخ',
  'detail.field.figures': 'المبلغ',
  'detail.field.nudge': 'الطباعة كلها',
  'detail.field.payee': 'المستفيد',
  'detail.field.words1': 'المبلغ بالحروف',
  'detail.field.words2': 'المبلغ بالحروف سطر 2',
  'detail.freshCode': 'اتستخدم كود جديد من تطبيق المصادقة',
  'detail.freshCodeNoMail': 'اتستخدم كود جديد من تطبيق المصادقة؛ إيميل الموافقة مااتبعتش',
  // {changes} lists the position changes
  'detail.fromTemplate': 'من «{name}»: {changes}',
  'detail.invitationSent': 'الدعوة اتبعتت',
  'detail.inviteNotSent': 'الحساب اتعمل؛ إيميل الدعوة مااتبعتش',
  'detail.newRecoveryCodes': 'أكواد استرداد جديدة؛ القديمة مبقتش شغالة',
  'detail.noChanges': 'مفيش تغيير في الأماكن',
  'detail.openedInSupport': 'اتفتح في وضع الدعم',
  'detail.passwordRecovery': 'كلمة السر + كود استرداد',
  'detail.passwordTotp': 'كلمة السر + تطبيق المصادقة',
  'detail.photoNotAllowed': 'الصورة ماتحمّلتش (غير مسموح)',
  'detail.photoReplaced': 'صورة الشيك اتغيّرت',
  'detail.photoViewed': 'صورة الشيك اتشافت',
  'detail.previousAddress': 'الإيميل القديم {email}؛ اتسجّل الخروج من كل الأجهزة',
  'detail.purge': 'التنظيف اليومي: {pending} طلب في الانتظار، {prev} نسخة محفوظة، {otp} سجل أكواد، {audit} حدث في السجل، {orphans} ملف لحسابات اتمسحت',
  'detail.recoveryForReset': 'اتستخدم لتغيير كلمة السر',
  'detail.recoveryForSignin': 'اتستخدم لتسجيل الدخول',
  'detail.recoveryForTotp': 'اتستخدم لتغيير تطبيق المصادقة',
  'detail.replacedPhoto': 'غيّر صورة الشيك بتاعة «{name}»',
  'detail.requestDeclined': 'طلب الدخول اترفض',
  'detail.resetWithFactors': 'اتغيّرت بتطبيق المصادقة وكود استرداد',
  // between two changes
  'detail.separator': '؛ ',
  'detail.signedOutAllDevices': 'اتسجّل الخروج من كل الأجهزة',
  'detail.signedOutEverywhere': 'اتسجّل الخروج من كل مكان',
  // text size of a field, e.g. "Amount size"
  'detail.size': 'مقاس {field}',
  'detail.supportEnded': 'جلسة الدعم خلصت',
  'detail.supportEndedUser': 'المسؤول خلّص مساعدتك في القوالب',
  'detail.supportStartedUser': 'المسؤول فتح قوالبك عشان يساعدك',
  'detail.supportSwitched': 'خلصت لما بدأ دعم لمستخدم تاني',
  'detail.totpReplaced': 'تطبيق المصادقة اتغيّر',
  'detail.viewedPhoto': 'شاف صورة الشيك بتاعة «{name}»',
  'detail.viewedTemplate': 'شاف القالب «{name}»',

  // --- Admin audit log ---
  'admin.audit.a.adminLocked': 'دخول المسؤول اتوقف أو اتقفل',
  'admin.audit.a.adminLogoutAll': 'المسؤول سجّل خروج من كل مكان',
  'admin.audit.a.adminPassword': 'كلمة سر المسؤول اتغيرت',
  'admin.audit.a.adminSetup': 'حساب المسؤول اتجهّز',
  'admin.audit.a.adminSignin': 'دخول المسؤول',
  'admin.audit.a.approved': 'موافقة على مستخدم',
  'admin.audit.a.blocked': 'حظر مستخدم',
  'admin.audit.a.deletedSelf': 'المستخدم مسح حسابه',
  'admin.audit.a.digest': 'الملخص اليومي اتبعت',
  'admin.audit.a.emailChanged': 'تغيير إيميل مستخدم',
  'admin.audit.a.invited': 'دعوة مستخدم',
  'admin.audit.a.overwrote': 'الكتابة فوق قالب',
  'admin.audit.a.purge': 'التنظيف اليومي',
  'admin.audit.a.recoveryNew': 'أكواد استرداد جديدة',
  'admin.audit.a.recoveryUsed': 'اتستخدم كود استرداد',
  'admin.audit.a.rejected': 'رفض طلب',
  'admin.audit.a.removed': 'حذف مستخدم',
  'admin.audit.a.replacedPhoto': 'تغيير صورة',
  'admin.audit.a.reverted': 'المستخدم رجّع تعديل المسؤول',
  'admin.audit.a.savedNew': 'حفظ نسخة جديدة',
  'admin.audit.a.supportEnded': 'إنهاء وضع الدعم',
  'admin.audit.a.supportStarted': 'بدء وضع الدعم',
  'admin.audit.a.totpReplaced': 'تغيير تطبيق المصادقة',
  'admin.audit.a.unblocked': 'فك حظر مستخدم',
  'admin.audit.a.viewedPhoto': 'عرض صورة',
  'admin.audit.a.viewedTemplate': 'عرض قالب',
  'admin.audit.allActions': 'كل الإجراءات',
  'admin.audit.group.admin': 'المسؤول',
  'admin.audit.group.support': 'وضع الدعم',
  'admin.audit.group.system': 'النظام',
  'admin.audit.group.users': 'المستخدمين',
  'admin.audit.lastDays#zero': 'آخر {count} يوم',
  'admin.audit.lastDays#one': 'آخر يوم',
  'admin.audit.lastDays#two': 'آخر يومين',
  'admin.audit.lastDays#few': 'آخر {count} أيام',
  'admin.audit.lastDays#many': 'آخر {count} يوم',
  'admin.audit.lastDays#other': 'آخر {count} يوم',
  'admin.audit.lastYear': 'آخر سنة',
  'admin.audit.noEvents': 'مفيش أحداث مطابقة للفلاتر دي.',
  'admin.audit.noOlder': 'مفيش أحداث أقدم.',
  // {note} is the admin's note
  'admin.audit.note': 'ملاحظة «{note}»',
  // {from} and {to} are entry numbers
  'admin.audit.showing': 'عرض {from}–{to}، الأحدث الأول',
  // tag before support actions
  'admin.audit.supportTag': 'دعم',
  // action filter entry, e.g. "Support: Viewed photo"
  'admin.audit.tagged': '{tag}: {label}',

  // --- Main app: text positions ---
  // screen reader name of a − button, e.g. "Date, Across X: minus 0.5 mm"
  'app.pos.aria.minus': '{field}، {what}: ناقص {step} {unit}',
  // screen reader name of a + button
  'app.pos.aria.plus': '{field}، {what}: زائد {step} {unit}',
  // screen reader name, {field} is the row label
  'app.pos.aria.pt': '{field}، مقاس الخط بالنقطة (فاضي = تلقائي)',
  // screen reader name, {field} is the row label
  'app.pos.aria.x': '{field}، بالعرض (X) بالمم',
  // screen reader name, {field} is the row label
  'app.pos.aria.y': '{field}، لتحت (Y) بالمم',
  // automatic size, {n} is the size in use
  'app.pos.autoValue': 'تلقائي ({n})',
  // button
  'app.pos.backToAuto': 'رجّع المقاس التلقائي',
  // badge
  'app.pos.changedByAdmin': 'عدّله المسؤول',
  'app.pos.kept': 'القيمة اللي قبلها اتحفظت.',
  'app.pos.label.date': 'التاريخ',
  'app.pos.label.figures': 'المبلغ بالأرقام (المربع)',
  'app.pos.label.payee': 'اسم المستفيد',
  'app.pos.label.words1': 'المبلغ بالحروف – السطر 1',
  'app.pos.label.words2': 'المبلغ بالحروف – السطر 2',
  'app.pos.locked': '🔒 مقفول – علّم عشان تعدّل',
  // unit, millimetres
  'app.pos.mm': 'مم',
  // {n} is a number of millimetres
  'app.pos.mmValue': '{n} مم',
  // unit, points
  'app.pos.pt': 'نقطة',
  'app.pos.ptAuto': 'نقطة (تلقائي)',
  'app.pos.ptFixed': 'نقطة (ثابت)',
  // {n} is a number of points
  'app.pos.ptValue': '{n} نقطة',
  // {max} in mm
  'app.pos.rangeNudge': 'الإزاحة لازم تكون بين -{max} و{max} مم.',
  // {min} and {max} in mm
  'app.pos.rangeX': 'المكان الأفقي (X) لازم يكون بين {min} و{max} مم.',
  // {min} and {max} in mm
  'app.pos.rangeY': 'المكان الرأسي (Y) لازم يكون بين {min} و{max} مم.',
  'app.pos.sameAsLine1': 'زي السطر 1',
  'app.pos.short.date': 'التاريخ',
  'app.pos.short.figures': 'المبلغ',
  // the shift of the whole print
  'app.pos.short.nudge': 'الإزاحة',
  'app.pos.short.payee': 'المستفيد',
  'app.pos.short.words1': 'الحروف 1',
  'app.pos.short.words2': 'الحروف 2',
  'app.pos.showAll': 'اعرض الكل',
  'app.pos.showOne': 'اعرض واحد',
  'app.pos.sizeSameAsLine1': 'مقاس الخط: زي السطر 1',
  'app.pos.stepPt': 'المقاس نقطة',
  'app.pos.stepX': 'بالعرض X',
  'app.pos.stepY': 'لتحت Y',
  'app.pos.unlocked': '🔓 مفتوح – بتعدّل',

  // --- Common ---
  // character counter, e.g. "22 / 200"
  'common.counter': '{n} / {max}',
  'common.done': 'تم',

  // --- Main app: templates ---
  'app.tpl.addedByAdmin': 'ضافه المسؤول',
  // {name} is the quoted template name in bold
  'app.tpl.adminAdded': 'المسؤول ضاف {name}. اطبع صفحة تجريبية على ورق عادي قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminAddedOn': 'المسؤول ضاف {name} يوم {date}. اطبع صفحة تجريبية على ورق عادي قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminChanged': 'المسؤول عدّل {name}. اطبع صفحة تجريبية على ورق عادي قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminChangedOn': 'المسؤول عدّل {name} يوم {date}. اطبع صفحة تجريبية على ورق عادي قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminSaved': 'المسؤول حفظ «{name}» {when}.',
  'app.tpl.aria.delete': 'حذف {name}',
  'app.tpl.aria.rename': 'تغيير اسم {name}',
  'app.tpl.aria.revert': 'إلغاء تعديل المسؤول على {name}',
  'app.tpl.aria.use': 'استخدام {name}',
  'app.tpl.cantLoad': 'مقدرناش نحمّل قوالبك دلوقتي.',
  'app.tpl.conflictHint': 'إعادة التحميل هتلغي تعديلاتك اللي ما اتحفظتش. «احفظ كنسخة» بيحتفظ بالاتنين.',
  'app.tpl.conflictTitle': 'القالب ده اتغيّر من ساعة ما فتحته',
  // suggested name of a copy
  'app.tpl.copyName': '{name} (نسخة)',
  'app.tpl.create': 'إنشاء',
  'app.tpl.created': 'اتعمل «{name}». اطبع صفحة تجريبية على ورق عادي، وظبّط لو محتاج، وبعدين احفظ.',
  // {date} and {time} of a save
  'app.tpl.dateAt': '{date} الساعة {time}',
  // suggested name of a new template
  'app.tpl.defaultName': 'شيكي',
  'app.tpl.delete': 'حذف',
  'app.tpl.deleteText': 'أماكنه وأي صورة محفوظة معاه هتتمسح.',
  'app.tpl.deleteTitle': 'حذف «{name}»؟ مش هينفع ترجع في ده.',
  'app.tpl.deleted': 'اتمسح «{name}».',
  'app.tpl.draftRestored': 'تعديلات الأماكن اللي ما اتحفظتش لـ «{name}» من آخر زيارة رجعت. احفظها، أو استخدم «الرجوع للقالب».',
  'app.tpl.editedByAdmin': 'عدّله المسؤول',
  'app.tpl.gone': 'القالب ده مبقاش موجود.',
  'app.tpl.goneRefreshed': 'القالب ده مبقاش موجود. القايمة اتحدّثت.',
  'app.tpl.gotIt': 'تمام، فهمت',
  // {time} is a short duration such as "5 min" or "3 h"
  'app.tpl.ago': 'من {time}',
  'app.tpl.inUse': 'مستخدم حاليًا',
  'app.tpl.justNow': 'لسه حالًا',
  // button that closes the dialog and keeps the edits
  'app.tpl.keepEditing': 'كمّل تعديل',
  'app.tpl.keptUntil': 'النسخة القديمة محفوظة لحد {date}',
  'app.tpl.limit': 'عندك {max} قالب، وده أقصى عدد مسموح. امسح واحد مش بتستخدمه الأول.',
  'app.tpl.loadedLatest': 'اتحمّلت آخر نسخة من «{name}».',
  'app.tpl.nameLabel': 'اسم القالب',
  'app.tpl.nameLength': 'اكتب اسم من 1 لـ {max} حرف.',
  'app.tpl.nameTaken': 'عندك قالب بنفس الاسم ده. اختار اسم تاني.',
  'app.tpl.newIntro': 'اعمل طباعة تجريبية على ورق عادي قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.newTitle': 'قالب جديد من التصميم القياسي',
  'app.tpl.notSaved': 'تعديلاتك ما اتحفظتش.',
  'app.tpl.notSavedList': 'تعديلاتك ({changes}) ما اتحفظتش.',
  'app.tpl.nothingToRevert': 'النسخة القديمة مبقتش محفوظة، فمفيش حاجة ترجع لها.',
  // {date} as "7 Dec"
  'app.tpl.onDay': 'يوم {date}',
  'app.tpl.otherDevice': '«{name}» اتحفظ على جهاز تاني {when}.',
  'app.tpl.photoAccount': 'صورة في حسابك',
  'app.tpl.photoDevice': 'صورة على الجهاز ده',
  'app.tpl.printTest': 'اطبع صفحة تجريبية',
  // text in quotation marks
  'app.tpl.quoted': '«{text}»',
  'app.tpl.recently': 'من شوية',
  'app.tpl.reloadTheirs': 'حمّل نسخته',
  'app.tpl.rename': 'تغيير الاسم',
  'app.tpl.renameTitle': 'تغيير اسم القالب',
  'app.tpl.renamed': 'الاسم اتغيّر لـ «{name}».',
  'app.tpl.revert': 'إلغاء تعديل المسؤول',
  'app.tpl.revertConflict': 'القالب ده اتحفظ في تاب أو شباك تاني. اعمل إعادة تحميل للصفحة عشان تشوف النسخة دي، وبعدين ارجع تاني لو لسه عايز.',
  'app.tpl.revertText': 'تعديل المسؤول هيتشال والنسخة اللي كانت قبله هترجع.',
  'app.tpl.revertTitle': 'ترجع لنسختك من «{name}»؟',
  'app.tpl.reverted': 'نسختك من «{name}» رجعت.',
  'app.tpl.saveCopy': 'احفظ نسخة',
  'app.tpl.saveCopyButton': 'احفظ كنسخة…',
  'app.tpl.saveCopyIntro': 'الأماكن الحالية هتتحفظ كقالب جديد. «{name}» هيفضل زي ما هو.',
  'app.tpl.saveCopyTitle': 'احفظ كنسخة',
  'app.tpl.saveMineCopy': 'احفظ تعديلاتي كنسخة منفصلة',
  'app.tpl.saveNewButton': 'احفظ كقالب جديد…',
  'app.tpl.saveNewIntro': 'الأماكن الحالية هتتحفظ كقالب جديد.',
  'app.tpl.saveNewTitle': 'احفظ كقالب جديد',
  'app.tpl.saveOffline': 'حفظ (من غير إنترنت)',
  'app.tpl.saveTo': 'احفظ في «{name}»',
  'app.tpl.saved': 'اتحفظ «{name}».',
  // {when} as "2 min ago"
  'app.tpl.savedAgo': 'اتحفظ {when}',
  'app.tpl.savedAs': 'اتحفظ باسم «{name}». وبقى هو القالب المستخدم دلوقتي.',
  'app.tpl.savedOn': 'اتحفظ {date}',
  'app.tpl.standardNote': 'الطباعة هتستخدم التصميم القياسي لحد ما يتحمّلوا. اعمل طباعة تجريبية على ورق عادي الأول.',
  'app.tpl.stillHere': 'ما اتحفظش. تعديلاتك لسه موجودة ومحفوظة على الجهاز ده.',
  'app.tpl.unsaved': 'تعديلات ما اتحفظتش – محفوظة على الجهاز ده لحد ما تحفظ',
  'app.tpl.use': 'استخدام',
  'app.tpl.yours': 'قوالبك',

  // --- Admin support mode ---
  // heading over the permissions, {name} is the user's first name
  'admin.support.allows': '{name} بيسمح بـ',
  // screen reader name, {field} is the row label
  'admin.support.aria.pt': '{field}، مقاس الخط بالنقطة، فاضي للتلقائي',
  // screen reader name, {field} is the row label
  'admin.support.aria.x': '{field}، بالعرض X بالمم',
  // screen reader name, {field} is the row label
  'admin.support.aria.y': '{field}، لتحت Y بالمم',
  'admin.support.backToUsers': 'الرجوع للمستخدمين',
  // {email} is the user's address
  'admin.support.banner': 'وضع الدعم: بتعدّل قوالب {email} – كل إجراء بيتسجّل والمستخدم بيتبلّغ',
  // {changes} lists the edits
  'admin.support.changed': 'اتغيّر: {changes}',
  'admin.support.colPt': 'المقاس (نقطة)',
  'admin.support.colText': 'النص',
  'admin.support.colX': 'بالعرض X (مم)',
  'admin.support.colXShort': 'X مم',
  'admin.support.colY': 'لتحت Y (مم)',
  'admin.support.colYShort': 'Y مم',
  'admin.support.confirmOverwrite': 'فاهم إن النسخة الحالية بتاعته هتتستبدل',
  'admin.support.discard': 'إلغاء التعديلات',
  'admin.support.discardText': 'تعديلاتك على «{name}» ما اتحفظتش.',
  'admin.support.discardTitle': 'تلغي تعديلاتك؟',
  'admin.support.emptyText': 'مفيش قوالب مستخدم مفتوحة. افتحها من المستخدمين بـ «افتح القوالب».',
  'admin.support.exit': 'اخرج من وضع الدعم',
  'admin.support.howToSave': 'طريقة الحفظ',
  // {name} is the user's name or email
  'admin.support.listTitle': 'قوالب {name}',
  'admin.support.modeNew': 'احفظ كنسخة جديدة (مستحسن)',
  'admin.support.modeOver': 'اكتب فوق القالب ده',
  'admin.support.newHint': 'هيعمل «{name}». الأصلي بتاعه مش هيتلمس.',
  'admin.support.noChanges': 'مفيش تعديلات لسه.',
  'admin.support.noPhoto': 'مفيش صورة محفوظة في الحساب للقالب ده. بنعرض صورة الشيك القياسية؛ بنص تجريبي بس.',
  'admin.support.noTemplates': 'المستخدم ده معندوش قوالب لسه.',
  'admin.support.noteLabel': 'ملاحظة للمستخدم (بتظهر على العلامة وفي الإيميل)',
  'admin.support.nudgeX': 'حرّك كل النص يمين (مم، بالسالب = شمال)',
  'admin.support.nudgeY': 'حرّك كل النص لتحت (مم، بالسالب = لفوق)',
  'admin.support.off': 'مقفول',
  'admin.support.on': 'شغّال',
  'admin.support.openAgain': 'افتح قوالبه',
  'admin.support.overHint': 'النسخة القديمة بتتحفظ 30 يوم؛ ويقدر يرجع لها.',
  'admin.support.overwrite': 'اكتب فوق القالب',
  'admin.support.overwritten': 'القالب اتكتب فوقه: {name}. المستخدم بيتبلّغ بالإيميل بأول تعديل في جلسة الدعم دي.',
  'admin.support.ownPhoto': 'بنعرض صورة الشيك بتاعة المستخدم نفسه بنص تجريبي. عمرها ما بتتطبع.',
  'admin.support.permEdit': 'تعديل الأماكن/المقاسات',
  'admin.support.permPhoto': 'عرض/تغيير الصورة',
  'admin.support.permsLabel': 'المستخدم بيسمح بإيه',
  'admin.support.photoNotAllowed': 'المستخدم مش سامح بالوصول للصورة. بنعرض صورة الشيك القياسية؛ بنص تجريبي بس.',
  'admin.support.photoReplaced': 'الصورة اتغيّرت. المستخدم هيتبلّغ بده في قايمة النشاط بتاعته.',
  'admin.support.photoShrink': 'بتتصغّر لـ JPEG أقصاه 400 KB في المتصفح ده قبل ما تتبعت.',
  'admin.support.posHelp': 'بالمم من الحافة الشمال / الحافة اللي فوق للشيك لحد بداية النص وخط السطر بتاعه. سيب المقاس فاضي للتلقائي.',
  'admin.support.posTitle': 'أماكن النص – «{name}»',
  'admin.support.previewLabel': 'معاينة القالب على صورة الشيك بنص تجريبي',
  'admin.support.ptRange': 'مقاس الخط لازم يكون بين {min} و{max} نقطة، أو فاضي للتلقائي.',
  'admin.support.readOnly': '{name} مش سامح للمسؤول يعدّل الأماكن والمقاسات، فالعرض ده للقراءة بس.',
  'admin.support.reload': 'إعادة تحميل القالب',
  'admin.support.replacePhoto': 'تغيير الصورة',
  'admin.support.replacePhotoPick': 'تغيير الصورة…',
  'admin.support.replaceText': 'الصورة المحفوظة في حسابه لـ «{name}» هتتغيّر. مش هينفع ترجع في ده. وهيتبلّغ.',
  'admin.support.replaceTitle': 'تغيّر صورة الشيك بتاعته؟',
  'admin.support.sameShort': '= سطر 1',
  'admin.support.saveNew': 'احفظ كنسخة جديدة',
  'admin.support.saveTitle': 'احفظ في حساب {name}',
  'admin.support.savedNew': 'اتحفظ كنسخة جديدة: {name}. المستخدم بيتبلّغ بالإيميل بأول تعديل في جلسة الدعم دي.',
  'admin.support.savingOff': 'الحفظ مقفول',
  'admin.support.sending': 'جاري تصغير الصورة وإرسالها…',
  'admin.support.stillOn': 'وضع الدعم لسه شغّال',
  'admin.support.stillOnText': 'كنت بتساعد {email}. افتح قوالبه تاني أو اخرج من وضع الدعم.',
  'admin.support.title': 'وضع الدعم',
  'admin.support.turnOn': 'يقدر يشغّل ده من البروفايل بتاعه.',

  // --- Admin profile ---
  'admin.profile.addPhoneTitle': 'ضيف الموبايل الجديد',
  'admin.profile.authTitle': 'تطبيق المصادقة',
  'admin.profile.changePassword': 'تغيير كلمة السر',
  'admin.profile.codesLabel': 'أكواد الاسترداد:',
  // {n} codes left of {total}
  'admin.profile.codesLeft': 'فاضل {n} من {total}',
  'admin.profile.codesNotSaved': 'أكواد الاسترداد الجديدة اتقفلت قبل ما تتحفظ. اعمل أكواد جديدة تاني وخليها في مكان آمن؛ القديمة مبقتش شغالة.',
  'admin.profile.codesNote': 'الأكواد الجديدة بتلغي كل القديمة. محتاج كود من تطبيق المصادقة.',
  'admin.profile.codesReady': 'أكواد الاسترداد الجديدة جاهزة. القديمة مبقتش شغالة.',
  'admin.profile.confirmPhone': 'أكّد الموبايل الجديد',
  'admin.profile.confirmWithCode': 'أكّد بكود من Microsoft Authenticator',
  'admin.profile.connected': 'Microsoft Authenticator متوصّل',
  'admin.profile.currentPassword': 'كلمة السر الحالية',
  'admin.profile.email': 'إيميل المسؤول',
  'admin.profile.emailHint': 'متضبط في إعدادات Vercel؛ غيّره من هناك.',
  'admin.profile.generate': 'اعمل أكواد جديدة',
  'admin.profile.logoutAll': 'تسجيل الخروج من كل مكان',
  'admin.profile.logoutAllNote': 'بيسجّل الخروج من كل الأجهزة، والجهاز ده كمان.',
  'admin.profile.logoutAllText': 'بيسجّل الخروج من كل جلسات المسؤول، والجلسة دي كمان. هتحتاج كلمة السر وكود من تطبيق المصادقة عشان تدخل تاني.',
  'admin.profile.logoutAllTitle': 'تسجيل الخروج من كل مكان؟',
  'admin.profile.newCodesTitle': 'أكواد الاسترداد الجديدة بتاعتك',
  'admin.profile.newEntryCode': 'الكود اللي من 6 أرقام من الحساب الجديد في التطبيق',
  'admin.profile.newPhone': '(موبايل جديد)',
  'admin.profile.notReplaced': 'تطبيق المصادقة ما اتغيّرش.',
  'admin.profile.nothingChanged': 'مفيش حاجة اتغيرت. تطبيق المصادقة الحالي لسه شغال.',
  'admin.profile.oneCodeUsed': 'اتستخدم كود استرداد واحد.',
  'admin.profile.passwordChanged': 'كلمة السر اتغيرت. جلسات المسؤول التانية اتسجّل خروجها.',
  'admin.profile.qrLabel': 'كود QR لإضافة fillmycheque admin على Microsoft Authenticator في الموبايل الجديد',
  'admin.profile.recoveryCode': 'كود الاسترداد',
  'admin.profile.regenText': 'الأكواد الجديدة بتلغي كل القديمة؛ والقديمة بتبطل تشتغل فورًا. اكتب الكود الحالي من Microsoft Authenticator عشان تكمّل.',
  'admin.profile.regenTitle': 'اعمل أكواد استرداد جديدة',
  'admin.profile.replaceButton': 'تغيير…',
  'admin.profile.replaceNote': 'محتاج كود تطبيق المصادقة الحالي أو كود استرداد.',
  'admin.profile.replaceText': 'استخدم ده لما تنقل لموبايل جديد. الأول أكّد إنه انت بالكود الحالي من Microsoft Authenticator، أو بكود استرداد لو الموبايل القديم مش معاك.',
  'admin.profile.replaceTitle': 'تغيير تطبيق المصادقة',
  'admin.profile.replaced': 'تطبيق المصادقة الجديد اتوصّل. جلسات المسؤول التانية اتسجّل خروجها. امسح “fillmycheque · admin” القديم من الموبايل القديم.',
  // screen reader only, after the code count
  'admin.profile.runningLow': '(قربت تخلص)',
  'admin.profile.samePassword': 'اختار كلمة سر جديدة مختلفة عن الحالية.',
  // {app} is the app name in bold
  'admin.profile.scan1': 'افتح {app} على الموبايل الجديد',
  'admin.profile.scanLead': 'وبعدين اكتب الكود اللي من 6 أرقام اللي ظاهر في الحساب الجديد.',
  // {date} is a short date
  'admin.profile.setUp': 'اتجهّز {date}',
  'admin.profile.signins': 'آخر عمليات الدخول',
  'admin.profile.timedOut': 'الوقت بتاع الخطوة دي خلص. ابدأ التغيير من الأول؛ تطبيق المصادقة الحالي لسه شغال.',
  'admin.profile.title': 'البروفايل',
  'admin.profile.useCode': 'استخدم كود تطبيق المصادقة بدل كده',
  'admin.profile.useRecovery': 'الموبايل القديم مش معاك؟ استخدم كود استرداد بدل كده',
  'admin.profile.usesUp': 'كود الاسترداد ده هيتستهلك.',

  // --- Admin analytics ---
  'admin.an.allActive': 'كل المستخدمين النشطين دخلوا في آخر {days} يوم.',
  'admin.an.c.active': 'المستخدمين النشطين',
  'admin.an.c.activeSum': 'المستخدمين اللي دخلوا أو استخدموا التطبيق: {today} النهارده، و{last7} في آخر 7 أيام، و{last30} في آخر 30 يوم.',
  'admin.an.c.emails': 'الإيميلات المبعوتة',
  'admin.an.c.emailsNote': 'الحد يومي ({limit})؛ اختار «أيام» عشان تقارن كل يوم بيه.',
  'admin.an.c.emailsSum': '{count} إيميل بعتهم التطبيق في الفترة دي.',
  'admin.an.c.emailsSumPeak': '{count} إيميل بعتهم التطبيق في الفترة دي، وأكتر يوم كان {day} ({peak}).',
  'admin.an.c.funnel': 'طلبات الدخول والحسابات',
  'admin.an.c.funnelSum': '{requests} طلب دخول، {approved} موافقة، {invited} دعوة، {rejected} رفض، و{removed} حساب اتحذف في الفترة دي.',
  'admin.an.c.hist': 'القوالب لكل مستخدم',
  'admin.an.c.histSum': 'كام مستخدم نشط عنده كام قالب.',
  'admin.an.c.newUsers': 'المستخدمين الجداد مع الوقت',
  'admin.an.c.newUsersSum': '{accounts} حساب جديد (بموافقة أو دعوة) و{requests} طلب في الفترة دي.',
  'admin.an.c.pace': 'عمليات الكتابة في التخزين الشهر ده',
  'admin.an.c.paceHint': 'وقّف على يوم، أو ركّز على الرسم واستخدم الأسهم، عشان تقرا قيمه.',
  'admin.an.c.paceSum': 'عمليات الكتابة وصلت {count} لحد دلوقتي ومتوقع توصل {projected} في آخر الشهر، والحد المجاني {limit}.',
  'admin.an.c.prints': 'الطباعة مع الوقت',
  'admin.an.c.printsNote': 'طباعتك انت (من «شيكاتي») بتتحسب لوحدها بعيد عن المستخدمين وبتظهر كجزء منفصل.',
  'admin.an.c.printsSum': '{count} طباعة للمستخدمين في {range}، منهم {pct} طباعة تجريبية.',
  'admin.an.c.printsSumMine': '{count} طباعة للمستخدمين في {range}، منهم {pct} طباعة تجريبية؛ وطباعتك انت ظاهرة لوحدها.',
  'admin.an.c.reads': 'عمليات القراءة من التخزين في الشهر',
  'admin.an.c.readsSum': '{count} عملية قراءة لحد دلوقتي الشهر ده من {limit} مجانًا كل شهر.',
  'admin.an.c.signins': 'عمليات الدخول',
  'admin.an.c.signinsNote': 'الفاشلة بتشمل كلمات السر والأكواد الغلط، ومعاها المحاولات لإيميلات مش معروفة.',
  'admin.an.c.signinsSum': '{ok} دخول ناجح و{failed} محاولة فاشلة ({pct})، مع {locks} مرة إيقاف أو قفل.',
  'admin.an.c.writes': 'عمليات الكتابة في التخزين في الشهر',
  'admin.an.c.writesSum': '{count} عملية كتابة لحد دلوقتي الشهر ده من {limit} مجانًا كل شهر؛ حفظ القوالب بيقف عند {pause}.',
  'admin.an.col.email': 'الإيميل',
  'admin.an.col.lastPrint': 'آخر طباعة',
  'admin.an.col.lastSignin': 'آخر دخول',
  'admin.an.col.name': 'الاسم',
  'admin.an.col.real': 'حقيقية',
  'admin.an.col.share': 'نسبة التجريبي',
  'admin.an.col.templates': 'القوالب',
  'admin.an.col.test': 'تجريبية',
  'admin.an.col.users': 'المستخدمين',
  'admin.an.day': 'اليوم',
  'admin.an.daysAgo#zero': 'من {count} يوم',
  'admin.an.daysAgo#one': 'من يوم',
  'admin.an.daysAgo#two': 'من يومين',
  'admin.an.daysAgo#few': 'من {count} أيام',
  'admin.an.daysAgo#many': 'من {count} يوم',
  'admin.an.daysAgo#other': 'من {count} يوم',
  'admin.an.hist.more': '{count} قوالب أو أكتر',
  // a range such as "3–5"
  'admin.an.hist.range': '{range} قوالب',
  'admin.an.hist.templates#zero': '{count} قالب',
  'admin.an.hist.templates#one': 'قالب واحد',
  'admin.an.hist.templates#two': 'قالبين',
  'admin.an.hist.templates#few': '{count} قوالب',
  'admin.an.hist.templates#many': '{count} قالب',
  'admin.an.hist.templates#other': '{count} قالب',
  'admin.an.i.emailsPeak': 'أعلى عدد إيميلات كان {count} يوم {day} (الحد {limit}).',
  'admin.an.i.emailsPeakClose': 'أعلى عدد إيميلات كان {count} يوم {day} (الحد {limit})، قريب من الحد اليومي.',
  'admin.an.i.emailsPeakPerDay': 'أعلى عدد إيميلات كان {count} يوم {day} (الحد {limit} في اليوم).',
  'admin.an.i.failed': '{pct}% من محاولات الدخول فشلت.',
  'admin.an.i.failedLocks': '{pct}% من محاولات الدخول فشلت ({locks} مرة إيقاف أو قفل).',
  'admin.an.i.idle#zero': 'مفيش مستخدمين ماادخلوش من {days} يوم أو أكتر.',
  'admin.an.i.idle#one': 'مستخدم واحد مادخلش من {days} يوم أو أكتر.',
  'admin.an.i.idle#two': 'مستخدمين اتنين ماادخلوش من {days} يوم أو أكتر.',
  'admin.an.i.idle#few': '{count} مستخدمين ماادخلوش من {days} يوم أو أكتر.',
  'admin.an.i.idle#many': '{count} مستخدم ماادخلوش من {days} يوم أو أكتر.',
  'admin.an.i.idle#other': '{count} مستخدم ماادخلوش من {days} يوم أو أكتر.',
  'admin.an.i.neverSignedIn#zero': 'مفيش مستخدمين متوافق عليهم ماادخلوش خالص.',
  'admin.an.i.neverSignedIn#one': 'مستخدم واحد متوافق عليه مادخلش خالص.',
  'admin.an.i.neverSignedIn#two': 'مستخدمين اتنين متوافق عليهم ماادخلوش خالص.',
  'admin.an.i.neverSignedIn#few': '{count} مستخدمين متوافق عليهم ماادخلوش خالص.',
  'admin.an.i.neverSignedIn#many': '{count} مستخدم متوافق عليهم ماادخلوش خالص.',
  'admin.an.i.neverSignedIn#other': '{count} مستخدم متوافق عليهم ماادخلوش خالص.',
  'admin.an.i.noPrints': 'مفيش طباعة اتحسبت في الفترة دي.',
  'admin.an.i.noTemplate#zero': 'مفيش مستخدمين نشطين من غير قالب.',
  'admin.an.i.noTemplate#one': 'مستخدم نشط واحد معندوش قالب لسه.',
  'admin.an.i.noTemplate#two': 'مستخدمين نشطين اتنين معندهمش قالب لسه.',
  'admin.an.i.noTemplate#few': '{count} مستخدمين نشطين معندهمش قالب لسه.',
  'admin.an.i.noTemplate#many': '{count} مستخدم نشط معندهمش قالب لسه.',
  'admin.an.i.noTemplate#other': '{count} مستخدم نشط معندهمش قالب لسه.',
  'admin.an.i.oneUser': 'مستخدم واحد عمل {pct}% من الطباعة في الشهور الظاهرة ({name}).',
  'admin.an.i.pending#zero': 'مفيش طلبات دخول مستنية قرار.',
  'admin.an.i.pending#one': 'طلب دخول واحد مستني قرار.',
  'admin.an.i.pending#two': 'طلبين دخول مستنيين قرار.',
  'admin.an.i.pending#few': '{count} طلبات دخول مستنية قرار.',
  'admin.an.i.pending#many': '{count} طلب دخول مستني قرار.',
  'admin.an.i.pending#other': '{count} طلب دخول مستني قرار.',
  'admin.an.i.printsDown': 'الطباعة قلّت {pct}% مقارنة بـ {period} ({count} دلوقتي).',
  'admin.an.i.printsStarted': 'الطباعة بدأت: {count} في الفترة دي، ومفيش في {period}.',
  'admin.an.i.printsUp': 'الطباعة زادت {pct}% مقارنة بـ {period} ({count} دلوقتي).',
  'admin.an.i.reads': 'القراءة من التخزين متوقع توصل {count} من {limit} الشهر ده.',
  'admin.an.i.testShare': 'الطباعة التجريبية {pct}% من كل الطباعة.',
  'admin.an.i.testShareHigh': 'الطباعة التجريبية {pct}% من كل الطباعة؛ ممكن المستخدمين يكونوا محتاجين مساعدة في الضبط.',
  'admin.an.i.writes': 'الكتابة في التخزين متوقع توصل {count} من {limit} الشهر ده ({pct}%).',
  'admin.an.i.writesPause': 'الكتابة في التخزين متوقع توصل {count} من {limit} الشهر ده؛ حفظ القوالب بيقف عند {pause}% ({pct}%).',
  'admin.an.inactiveTitle': 'المستخدمين غير النشطين',
  'admin.an.includeMine': 'ضمّن طباعتي أنا',
  'admin.an.insights': 'ملاحظات',
  'admin.an.lead': 'الخدمة بتتستخدم إزاي: الطباعة والمستخدمين وعمليات الدخول والإيميلات والتخزين. أعداد بس؛ عمرنا ما بنخزّن أي حاجة اتكتبت على شيك. الطباعة بتتحسب لما نافذة الطباعة اللي اتفتحت من «طباعة» أو «طباعة تجريبية» تخلص (المتصفح مايقدرش يفرّق بين صفحة اتطبعت ونافذة اتلغت).',
  'admin.an.loading': 'جاري تحميل الإحصائيات…',
  'admin.an.manage': 'إدارة الحسابات من المستخدمين',
  // month and year, e.g. "Dec 2026"
  'admin.an.month': '{month} {year}',
  'admin.an.monthHead': 'الشهر',
  'admin.an.neverSignedIn': 'مادخلش خالص',
  'admin.an.noChange': 'مفيش تغيير',
  'admin.an.noTop': 'مفيش طباعة اتحسبت للمستخدمين الحاليين في الشهور الظاهرة.',
  'admin.an.nothing': 'مفيش حاجة ملفتة لسه.',
  // a percentage
  'admin.an.pct': '{n}%',
  'admin.an.period': 'الفترة',
  // the period compared with
  'admin.an.prev.days': 'الـ 30 يوم اللي قبلها',
  'admin.an.prev.weeks': 'الـ 12 أسبوع اللي قبلها',
  'admin.an.range.all': 'كل المدة',
  'admin.an.range.days': 'آخر 30 يوم',
  'admin.an.range.months': 'آخر 12 شهر',
  'admin.an.range.weeks': 'آخر 12 أسبوع',
  'admin.an.rangeIn.all': 'كل المدة',
  // inside a sentence: "12 prints by users in the last 30 days"
  'admin.an.rangeIn.days': 'آخر 30 يوم',
  'admin.an.rangeIn.months': 'آخر 12 شهر',
  'admin.an.rangeIn.weeks': 'آخر 12 أسبوع',
  'admin.an.refresh': 'تحديث',
  'admin.an.s.active': 'المستخدمين النشطين',
  'admin.an.s.activeMonth': 'المستخدمين النشطين في الشهر',
  'admin.an.s.activeWeek': 'المستخدمين النشطين (أكتر يوم زحمة)',
  'admin.an.s.approved': 'متوافق عليهم',
  'admin.an.s.dailyLimit': 'الحد اليومي',
  'admin.an.s.deleted': 'مسحها أصحابها',
  'admin.an.s.failed': 'فاشلة',
  'admin.an.s.freeLimit': 'الحد المجاني',
  'admin.an.s.invited': 'مدعوين',
  'admin.an.s.locked': 'متوقف أو مقفول',
  'admin.an.s.myPrints': 'طباعتي',
  'admin.an.s.newAccounts': 'حسابات جديدة',
  'admin.an.s.onPace': 'المتوقع',
  'admin.an.s.pausesAt': 'الحفظ بيقف عند',
  'admin.an.s.reads': 'عمليات القراءة',
  'admin.an.s.realPrints': 'طباعة حقيقية',
  'admin.an.s.rejected': 'مرفوضين',
  'admin.an.s.removed': 'انت حذفتها',
  'admin.an.s.requests': 'طلبات الدخول',
  'admin.an.s.reserve': 'محجوز لأكواد الدخول من',
  'admin.an.s.successful': 'ناجحة',
  'admin.an.s.testPrints': 'طباعة تجريبية',
  'admin.an.s.writes': 'عمليات الكتابة',
  'admin.an.s.writesSoFar': 'الكتابة لحد دلوقتي',
  'admin.an.seg.all': 'الكل',
  'admin.an.seg.days': 'أيام',
  'admin.an.seg.months': 'شهور',
  'admin.an.seg.weeks': 'أسابيع',
  'admin.an.since': 'البيانات من {month} · {range} · تقريبية · آخر تحديث {time}. الأيام بتوقيت UTC.',
  'admin.an.tile.activeSub': '{count} في آخر 30 يوم',
  'admin.an.tile.activeToday': 'المستخدمين النشطين النهارده',
  'admin.an.tile.emails': 'الإيميلات النهارده',
  'admin.an.tile.emailsSub': 'الحد اليومي لحساب الإيميل؛ آخر {count} محجوزين لأكواد الدخول',
  'admin.an.tile.inactive': 'المستخدمين غير النشطين',
  'admin.an.tile.inactiveSub': 'مادخلوش من {days}+ يوم، أو ولا مرة',
  'admin.an.tile.newUsers': 'مستخدمين جداد',
  'admin.an.tile.newUsersSub': '{approved} بموافقة · {invited} بدعوة',
  'admin.an.tile.pace': 'المتوقع {count} (تقريبًا)',
  'admin.an.tile.prints': 'الطباعة',
  'admin.an.tile.printsSub': '{real} حقيقية · {test} تجريبية',
  'admin.an.tile.reads': 'القراءة من التخزين الشهر ده',
  'admin.an.tile.waiting': 'طلبات مستنية',
  'admin.an.tile.waitingSub': '{count} حساب نشط',
  'admin.an.tile.writes': 'الكتابة في التخزين الشهر ده',
  'admin.an.title': 'الإحصائيات',
  'admin.an.topRemoved': 'حسابات اتحذفت: {real} طباعة حقيقية و{test} تجريبية، محسوبين في الإجمالي من غير أسامي.',
  // {month} as "Dec 2026"
  'admin.an.topSince': 'من {month}.',
  'admin.an.topTitle': 'أكتر المستخدمين طباعة',
  'admin.an.unknown': 'مش معروف',
  'admin.an.upFromZero': 'زيادة من 0',
  // a change and the period compared with, e.g. "+25% vs the 30 days before"
  'admin.an.vs': '{change} مقارنة بـ {period}',
  'admin.an.week': 'الأسبوع',
  // week commencing, e.g. "w/c 30 Nov"
  'admin.an.weekOf': 'أسبوع {day}',

  // --- Admin charts ---
  'admin.chart.count': 'العدد',
  'admin.chart.empty': 'مفيش حاجة اتحسبت في الفترة دي لسه.',
  'admin.chart.hint': 'وقّف على عمود، أو ركّز على الرسم واستخدم الأسهم، عشان تقرا قيمه.',
  'admin.chart.legend': 'مفتاح الرسم',
  'admin.chart.period': 'الفترة',
  // screen reader name of a chart, {title} is its title
  'admin.chart.plotLabel': '{title}. الأسهم بتقرا القيم؛ والجدول اللي تحت فيه كل الأرقام.',
  // what a screen reader calls the chart element
  'admin.chart.role': 'رسم بياني',
  'admin.chart.showTable': 'اعرض كجدول',
  'admin.chart.step': 'الخطوة',
  'admin.chart.total': 'الإجمالي {n}',

  // --- Main app: banners ---
  'app.banner.offline': 'انت مش متصل بالإنترنت. الطباعة شغالة بالقالب المفتوح؛ والحفظ هيستنى لحد ما ترجع أونلاين.',
  'app.banner.offlineNoTemplate': 'انت مش متصل بالإنترنت. قوالبك مش هتتحمّل دلوقتي، فالطباعة هتستخدم التصميم القياسي. اعمل طباعة تجريبية على ورق عادي الأول.',
  'app.banner.signInAgain': 'سجّل دخول تاني',

  // --- Main app: printing ---
  'app.main.applyWords': 'دوس ✓ في خانة المبلغ بالحروف عشان تطبّق تعديلك الأول (أو شيل العلامة من «تعديل المبلغ بالحروف»).',
  'app.main.backToPrinting': 'الرجوع للطباعة',
  'app.main.badAmount': 'اكتب مبلغ صحيح، مثلًا 1500 أو 1500.50',
  // {fields} lists what is missing
  'app.main.fillIn': 'من فضلك اكتب {fields} الأول (أو شيل العلامة).',
  // between the missing items
  'app.main.listSep': '، ',
  'app.main.logoutOffline': 'انت مش متصل بالإنترنت، فمقدرناش نسجّل خروجك على السيرفر. بيانات الشيك اتمسحت من الجهاز ده. سجّل خروج تاني لما ترجع أونلاين.',
  'app.main.missingAmount': 'مبلغ صحيح',
  'app.main.missingDate': 'التاريخ',
  'app.main.missingPayee': 'اسم المستفيد',
  'app.main.nothingTicked': 'مفيش حاجة متعلّم عليها للطباعة. علّم على واحد على الأقل من التاريخ أو اسم المستفيد أو المبلغ.',
  'app.main.profileFailed': 'مقدرناش نفتح البروفايل والإعدادات دلوقتي. اعمل إعادة تحميل للصفحة وحاول تاني.',
  // {words} and {figures} are the amount as it prints
  'app.main.words': 'بالحروف: {words} ·  بالأرقام: {figures}',
  'app.main.wordsEdited': 'بالحروف (متعدّل): {words} ·  بالأرقام: {figures}',
  'app.main.wordsEmpty': 'المبلغ بالحروف هيظهر هنا.',

  // --- Main app: profile ---
  'app.act.aTemplate': 'قالب',
  // {name} is the quoted template name
  'app.act.added': 'ضاف القالب {name}',
  'app.act.changed': 'عدّل {name}',
  // {changes} lists the position changes
  'app.act.changedWith': 'عدّل {name} ({changes})',
  'app.act.empty': 'مفيش حاجة لسه. لما المسؤول يفتح أو يعدّل قوالبك، هتظهر هنا.',
  'app.act.ended': 'خلّص مساعدتك في القوالب',
  // unread badge, {n} items
  'app.act.new': '{n} جديد',
  'app.act.newBadge': 'جديد',
  // {note} is the admin's note
  'app.act.note': 'ملاحظة: «{note}»',
  'app.act.other': 'إجراء من المسؤول على حسابك',
  'app.act.replacedPhoto': 'غيّر صورة الشيك بتاعة {name}',
  'app.act.revert': 'تراجع',
  'app.act.revertLabel': 'إلغاء تعديل المسؤول على {name}',
  'app.act.reverted': 'انت لغيت تعديل المسؤول على {name}',
  'app.act.started': 'فتح قوالبك عشان يساعدك',
  'app.act.title': 'نشاط المسؤول على حسابي',
  'app.act.viewedPhoto': 'شاف صورة الشيك بتاعة {name}',
  'app.act.viewedTemplate': 'شاف القالب {name}',
  'app.del.button': 'امسح حسابي وكل البيانات…',
  'app.del.buttonShort': 'امسح حسابي…',
  'app.del.checkFields': 'اكتب {word} وكلمة السر بتاعتك، وبعدين حاول تاني.',
  'app.del.note': 'بيمسح القوالب والصور المحفوظة وبيانات الدخول. مش هينفع ترجع فيه.',
  'app.del.passwordNote': 'اكتب كلمة السر الحالية عشان تأكد إنه انت.',
  'app.del.region': 'مسح الحساب',
  'app.del.submit': 'امسح كل حاجة',
  'app.del.text': 'ده بيمسح قوالبك والصور المحفوظة في حسابك وبيانات الدخول. صورك والمسودات اللي على الجهاز ده هتتمسح كمان؛ والحسابات التانية على المتصفح ده هتفضل زي ما هي.',
  'app.del.title': 'تمسح حسابك وكل البيانات؟',
  // {word} is DELETE in bold
  'app.del.typeWord': 'اكتب {word} للتأكيد',
  // {word} is DELETE, which is typed as it is
  'app.del.wrongPassword': 'كلمة السر دي مش صح، فمفيش حاجة اتمسحت. المحاولات الغلط الكتير بتوقف حسابك لمدة 15 دقيقة.',
  'app.perm.edit': 'المسؤول يقدر يعدّل أماكني/مقاساتي',
  'app.perm.editText': 'بيسمح لصاحب الخدمة يصلّح قالب مش مظبوط. كل تعديل بيتعلّم عليه، وبيتبعتلك بالإيميل، وتقدر تلغيه.',
  'app.perm.photo': 'المسؤول يقدر يشوف/يغيّر صورة الشيك بتاعتي',
  'app.perm.photoText': 'صورتك فيها بيانات حسابك. لو ده مقفول، المسؤول بيستخدم صورة الشيك القياسية.',
  'app.perm.title': 'المسؤول يقدر يعمل إيه في حسابي',
  'app.profile.activityRow': 'نشاط المسؤول',
  'app.profile.email': 'الإيميل (اللي بتدخل بيه)',
  'app.profile.emailHint': 'عشان تغيّر إيميلك، كلّم المسؤول.',
  'app.profile.emailHintShort': 'عشان تغيّره، كلّم المسؤول.',
  'app.profile.emailShort': 'الإيميل',
  'app.profile.langHint': 'بتتستخدم للصفحات دي وللإيميلات اللي بنبعتهالك.',
  'app.profile.logoutAllText': 'بيسجّل الخروج من كل الأجهزة، والجهاز ده كمان. هتحتاج كلمة السر وكود يوصلك على الإيميل عشان تدخل تاني.',
  'app.profile.more': 'إعدادات أكتر',
  'app.profile.title': 'البروفايل والإعدادات',
  'app.pw.backToProfile': 'الرجوع للبروفايل',
  'app.pw.blocked': 'مفيش حاجة اتغيرت. حاول تاني بعدين.',
  'app.pw.changed': 'كلمة السر اتغيرت. أجهزتك التانية اتسجّل خروجها وبعتنالك إيميل تأكيد.',
  'app.pw.checkPasswords': 'راجع كلمات السر وحاول تاني.',
  // {email} is the masked address
  'app.pw.codeLead': 'اكتب الكود اللي بعتناه على {email} عشان تخلّص تغيير كلمة السر.',
  'app.pw.confirmTitle': 'تغيير كلمة السر · تأكيد',
  'app.pw.enterCurrent': 'اكتب كلمة السر الحالية.',
  'app.pw.next': 'الخطوة الجاية: هنبعتلك كود على الإيميل للتأكيد.',
  'app.pw.noMatch': 'كلمات السر الجديدة مش متطابقة.',
  'app.pw.notChanged': 'كلمة السر ما اتغيرتش.',
  'app.pw.timedOut': 'الوقت بتاع الخطوة دي خلص. دوس «متابعة» عشان يوصلك كود جديد.',
  'app.pw.wrongCurrent': 'كلمة السر الحالية غلط. المحاولات الغلط الكتير بتوقف حسابك لمدة 15 دقيقة.',
  'app.pw.yourEmail': 'إيميلك',

  // --- Admin workspace ---
  'app.ws.back': 'الرجوع للوحة المسؤول',
  'app.ws.endSoon': 'جلسة المسؤول هتخلص قريب (الحد 4 ساعات).',
  'app.ws.endWarn': 'جلسة المسؤول هتخلص بعد {time} (الحد 4 ساعات). اطبع أو احفظ اللي محتاجه دلوقتي؛ هتحتاج تسجّل دخول تاني.',
  // {time} as "3 h 12 min"
  'app.ws.endsIn': 'الجلسة هتخلص بعد {time}',
  'app.ws.idleSoon': 'هيتسجّل خروجك قريب لأن مفيش أي نشاط من فترة.',
  'app.ws.idleWarn': 'هيتسجّل خروجك بعد {time} لأن مفيش أي نشاط من فترة.',
  'app.ws.note': 'قوالبك انت، مش حساب مستخدم.',
  'app.ws.region': 'مساحة عمل المسؤول',
  'app.ws.stay': 'خليني مسجّل',
  'app.ws.title': 'شيكاتي (مساحة عمل المسؤول)',
  'app.ws.underMinute': 'أقل من دقيقة',
  'app.ws.wordmark': 'مساحة عمل المسؤول في fillmycheque، اطبع شيك',

  // --- Page titles ---
  'title.workspace': 'شيكاتي · المسؤول · fillmycheque',

  // --- Main app: cheque photo ---
  'app.photo.addFirst': 'ضيف صورة الأول.',
  'app.photo.addFirstHint': 'ضيف صورة الأول. هتفضل على الجهاز ده إلا لو شغّلت الخيار ده.',
  'app.photo.chooseFirst': 'اختار أو اعمل قالب الأول.',
  'app.photo.copyDeleted': 'النسخة اللي في حسابك اتمسحت. الصورة هتفضل على الجهاز ده.',
  'app.photo.deviceOnly': 'محفوظة على الجهاز ده بس',
  'app.photo.inAccount': 'محفوظة في حسابك (مشفّرة)',
  'app.photo.keepFailed': 'المتصفح ده مقدرش يحتفظ بالصورة. اتأكد إنه مش في الوضع الخاص وحاول تاني.',
  // {state} is "saved on this device only" in bold
  'app.photo.nowDevice': 'دلوقتي: {state}. شغّله عشان تشوفها على أجهزتك التانية.',
  'app.photo.nowKept': 'الصورة بقت محفوظة في حسابك (مشفّرة).',
  // {state} is "kept in your account (encrypted)" in bold
  'app.photo.nowOnline': 'دلوقتي: {state} وعلى الجهاز ده. اقفله عشان تخليها على الجهاز ده بس.',
  'app.photo.off': 'مقفول',
  'app.photo.on': 'شغّال',
  'app.photo.readError': 'مقدرناش نقرا الصورة دي. استخدم JPG أو PNG؛ هتتصغّر لـ 400 KB.',
  'app.photo.readFailed': 'المتصفح ده مقدرش يقرا الصورة. اختارها تاني.',
  'app.photo.remove': 'شيل الصورة',
  'app.photo.removeBoth': 'الصورة هتتشال من الجهاز ده ومن حسابك. الطباعة مش هتتأثر.',
  'app.photo.removeDevice': 'الصورة هتتشال من الجهاز ده. الطباعة مش هتتأثر.',
  'app.photo.removeFailed': 'المتصفح ده مقدرش يشيل الصورة. حاول تاني.',
  'app.photo.removeTitle': 'تشيل الصورة؟',
  'app.photo.removed': 'الصورة اتشالت. صورة الشيك القياسية ظاهرة تاني.',
  // {kb} is the size in kilobytes
  'app.photo.savedBoth': 'الصورة اتحفظت على الجهاز ده وفي حسابك ({kb} KB).',
  'app.photo.savedDevice': 'الصورة اتحفظت على الجهاز ده ({kb} KB). هي للإرشاد بس وعمرها ما بتتطبع.',
  'app.photo.shrinking': 'جاري تصغير الصورة…',

  // --- Main app: page ---
  'app.bar.empty': 'معندكش قوالب لسه. ابدأ من تصميم الشيك القياسي، اعمل طباعة تجريبية على ورق عادي، وبعدين احفظه.',
  'app.bar.label': 'القالب',
  'app.bar.loading': 'جاري تحميل قوالبك…',
  'app.bar.start': 'ابدأ من التصميم القياسي',
  'app.form.amount': 'المبلغ (درهم)',
  // keep the example number in Western digits
  'app.form.amountHint': 'مثلًا 1500.50',
  'app.form.applyWords': 'طبّق الكلام ده',
  'app.form.date': 'التاريخ',
  'app.form.editWords': 'تعديل المبلغ بالحروف',
  'app.form.label': 'بيانات الشيك',
  'app.form.payee': 'اسم المستفيد',
  'app.form.payeeHint': 'الاسم بالظبط زي ما لازم يظهر',
  'app.form.printAmount': 'اطبع المبلغ',
  'app.form.printDate': 'اطبع التاريخ',
  'app.form.printPayee': 'اطبع اسم المستفيد',
  'app.form.privacy': 'التاريخ والمستفيد والمبلغ بيفضلوا على الجهاز ده. عمرهم ما بيتبعتوا للسيرفر، حتى لما تحفظ قالب.',
  'app.form.privacyShort': 'عمرها ما بتتبعت للسيرفر.',
  'app.form.wordsLabel': 'المبلغ بالحروف زي ما لازم يتطبع',
  'app.how.alone': 'لوحده',
  // {lead} is "Before using a real cheque:" in bold, {test} is the button name "Test print"
  'app.how.before': '{lead} قص حتة ورق عادي بمقاس الشيك (195 × 95 مم)، وحطها بنفس الطريقة ودوس {test}. حطها فوق شيك قدام النور. لو الكلام مش في مكانه، حرّكه من «أماكن النص» أو استخدم «الطباعة طالعة مزاحة؟» واعمل تجربة تاني.',
  'app.how.beforeLead': 'قبل ما تستخدم شيك حقيقي:',
  'app.how.colour': 'أبيض وأسود',
  'app.how.headers': 'مقفولة',
  'app.how.layout': 'عمودي (Portrait)',
  'app.how.margins': 'بدون (None)',
  'app.how.scale': '100% / الافتراضي',
  // {alone} is the word "alone" in bold
  'app.how.step1': 'حط الشيك {alone} في مكان الورق في الطابعة (الفتحة اللي ورا أو التغذية اليدوية لو موجودة)، بنفس الاتجاه بتاع الطباعة التجريبية، ودليل الورق لازق فيه.',
  // {print} is the button name "Print cheque"
  'app.how.step2': 'اكتب التاريخ والمستفيد والمبلغ، وبعدين دوس {print}.',
  // placeholders are the print settings in bold; {paper} is A4
  'app.how.step3': 'في نافذة الطباعة: اختار الطابعة، والمقياس {scale} (مش «ملاءمة للصفحة»)، والهوامش {margins}، والرأس والتذييل {headers}، و{colour}. مقاس الورق {paper}، والاتجاه {layout}.',
  'app.how.step4': 'راجع الشيك بعد الطباعة، وبعدين امضيه بإيدك. لو في أي حاجة مش في مكانها، قطّع الشيك ده (أتلفه) واستخدم واحد جديد. ماتصلّحهوش.',
  'app.how.title': 'إزاي تطبع',
  'app.list.new': '+ جديد من التصميم القياسي',
  'app.menu.label': 'القايمة',
  'app.menu.logout': 'تسجيل الخروج',
  'app.menu.open': 'القايمة ▾',
  'app.menu.print': 'اطبع شيك',
  'app.menu.profile': 'البروفايل والإعدادات',
  'app.menu.templates': 'قوالبي',
  'app.phoneNote': 'بتطبع من الموبايل: اعمل تجربة على ورق عادي الأول.',
  'app.photo.cleaned': 'بتتصغّر وتتنضّف في المتصفح بتاعك (بيانات الـ GPS والكاميرا المخفية بتتشال) قبل ما تتحفظ. هي للإرشاد على الشاشة بس وعمرها ما بتتطبع.',
  'app.photo.keep': 'احفظ الصورة دي في حسابي (مشفّرة)',
  'app.photo.take': '📷 صوّر أو ارفع صورة',
  'app.photo.tip': 'نصيحة: غطّي رقم الحساب والـ IBAN قبل الرفع. المهم التصميم بس.',
  'app.photo.title': 'صورة الشيك للقالب ده',
  'app.photo.upload': '⬆ ارفع صورة الشيك',
  'app.pos.chips': 'اختار النص اللي عايز تحرّكه',
  'app.pos.colPt': 'مقاس الخط',
  'app.pos.colX': 'بالعرض (X)',
  'app.pos.colY': 'لتحت (Y)',
  'app.pos.help': 'بالمم من الحافة الشمال / الحافة اللي فوق للشيك لحد بداية النص وخط السطر بتاعه؛ 1 سم = 10 مم. مقاس الخط بالنقطة: الخانة بتوضح المقاس المستخدم؛ اكتب رقم عشان تثبّته، وفضّي الخانة عشان ترجع للتلقائي.',
  'app.pos.kept2': 'التعديلات بتظهر على صورة الشيك على طول وبتتحفظ على الجهاز ده لحد ما تحفظ. القفل بيرجع لما تطبع أو تعمل إعادة تحميل.',
  'app.pos.nudgeX': 'حرّك النص يمين (مم، بالسالب = شمال)',
  'app.pos.nudgeY': 'حرّك النص لتحت (مم، بالسالب = لفوق)',
  'app.pos.reset': 'الرجوع للقالب',
  'app.pos.shifted': 'الطباعة طالعة مزاحة؟ ظبّطها هنا',
  'app.pos.shiftedNote': '(أغلب الناس مش بيحتاجوا ده)',
  'app.pos.title': 'أماكن النص',
  'app.preview': 'معاينة الشيك وعليه النص بتاعك',
  'app.print.print': 'اطبع الشيك',
  'app.print.printLong': '2. اطبع الشيك',
  'app.print.test': 'طباعة تجريبية',
  'app.print.testLong': '1. طباعة تجريبية (ورق عادي)',
  'app.skip': 'روح لبيانات الشيك',
  'app.wordmark': 'fillmycheque، اطبع شيك',

  // --- Emails (sent by the mail relay; apps-script/MailText.gs is built from these) ---
  'mail.approved.subject': 'تمت الموافقة على دخولك لـ fillmycheque',
  'mail.approved.text': 'تمت الموافقة على طلبك لاستخدام fillmycheque. اعمل كلمة السر بتاعتك عشان تبدأ:',
  'mail.codeIgnore': 'لو انت ما طلبتش الكود ده، تقدر تتجاهل الإيميل ده؛ ممكن حد يكون كتب إيميلك بالغلط.',
  'mail.deleted.photos': 'صور الشيكات المحفوظة على أجهزتك بس هتفضل موجودة لحد ما تمسحها من المتصفح.',
  'mail.deleted.subject': 'حسابك على fillmycheque اتمسح',
  'mail.deleted.text': 'حسابك على fillmycheque وكل حاجة كانت محفوظة فيه اتمسحوا.',
  'mail.digest.link': 'افتح صفحة المسؤول',
  'mail.digest.subject': 'fillmycheque: طلبات دخول مستنية',
  // {count} requests are waiting, {newCount} of them arrived since the last summary
  'mail.digest.text#zero': 'مفيش طلبات دخول مستنية مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#one': 'في طلب دخول واحد مستني مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#two': 'في طلبين دخول مستنيين مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#few': 'في {count} طلبات دخول مستنية مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#many': 'في {count} طلب دخول مستني مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#other': 'في {count} طلب دخول مستني مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.emailChanged.notYou': 'لو ما كنتش متوقع ده، رد على الإيميل ده عشان تتواصل مع المسؤول.',
  'mail.emailChanged.subject': 'إيميل حسابك على fillmycheque اتغيّر',
  'mail.emailChanged.text': 'الإيميل بتاع حسابك على fillmycheque اتغيّر. من دلوقتي ادخل بالإيميل الجديد.',
  'mail.expires': 'صلاحيته بتنتهي بعد 5 دقايق.',
  'mail.hello': 'أهلًا،',
  // {name} is the name the admin typed for the invited person
  'mail.helloName': 'أهلًا {name}،',
  'mail.invited.subject': 'انت مدعو لـ fillmycheque',
  'mail.invited.text': 'انت مدعو تستخدم fillmycheque عشان تملا شيكاتك بنفسك. اعمل كلمة السر بتاعتك عشان تبدأ:',
  'mail.locked.notYou': 'لو ده ما كانش انت، غيّر كلمة السر أول ما تقدر تدخل تاني، ورد على الإيميل ده عشان تبلّغ المسؤول.',
  'mail.locked.ok': 'لو ده كان انت، استنى شوية وحاول تاني.',
  'mail.locked.subject': 'تسجيل الدخول لحسابك على fillmycheque اتوقف مؤقتًا',
  'mail.locked.text': 'حصلت كذا محاولة بكلمة سر غلط على حسابك في fillmycheque، فتسجيل الدخول متوقف لفترة.',
  'mail.openApp': 'افتح fillmycheque',
  'mail.pwChanged.notYou': 'لو ده ما كانش انت، كلّم المسؤول بالرد على الإيميل ده.',
  'mail.pwChanged.ok': 'لو ده كان انت، مش محتاج تعمل أي حاجة تانية.',
  'mail.pwChanged.subject': 'كلمة السر بتاعة حسابك على fillmycheque اتغيّرت',
  'mail.pwChanged.text': 'كلمة السر بتاعة حسابك على fillmycheque اتغيّرت دلوقتي حالًا.',
  // security warning: keep "do not share this code" exactly
  'mail.pwchange.ignore': 'لو انت ما طلبتش تغيير كلمة السر، ماتشاركش الكود ده مع حد. غيّر كلمة السر ورد على الإيميل ده عشان تبلّغ المسؤول.',
  'mail.pwchange.intro': 'استخدم الكود ده عشان تأكد كلمة السر الجديدة:',
  'mail.pwchange.subject': 'أكّد تغيير كلمة السر بتاعة fillmycheque',
  'mail.reset.intro': 'استخدم الكود ده عشان تعيد تعيين كلمة السر:',
  'mail.reset.subject': 'كود إعادة تعيين كلمة السر بتاعة fillmycheque',
  'mail.setup.intro': 'استخدم الكود ده عشان تعمل كلمة السر بتاعتك:',
  'mail.setup.subject': 'كود إعداد حسابك على fillmycheque',
  'mail.setupLink': 'اعمل كلمة السر بتاعتك',
  'mail.signin.ignore': 'لو انت ما حاولتش تدخل، تقدر تتجاهل الإيميل ده؛ ممكن حد يكون كتب إيميلك بالغلط.',
  'mail.signin.intro': 'كود الدخول بتاعك هو:',
  'mail.signin.subject': 'كود الدخول بتاعك على fillmycheque',
  // {note} is the note the admin typed
  'mail.support.note': 'ملاحظة من المسؤول: {note}',
  'mail.support.subject': 'قالب في حسابك على fillmycheque اتحدّث',
  'mail.support.test': 'من فضلك جرّبه على ورق عادي الأول قبل ما تطبع على شيك حقيقي. تقدر تلغي التعديل من قايمة القوالب خلال 30 يوم.',
  // {templateName} is the template's name; keep the quotation marks around it
  'mail.support.text': 'المسؤول عدّل أو ضاف قالب شيك في حسابك: «{templateName}».',

  // --- Main app: amount in words ---
  'app.words.applied': 'اتطبّق – الشيك دلوقتي بيستخدم الصيغة بتاعتك.',
  'app.words.automatic': 'رجعنا للصيغة التلقائية.',
  'app.words.needAmount': 'اكتب مبلغ صحيح الأول.',
  'app.words.reset': 'المبلغ اتغيّر – الحروف رجعت تلقائي. عدّل تاني لو محتاج.',
  'app.words.typeHint': 'اكتب الصيغة بتاعتك، وبعدين دوس ✓ (أو Enter) عشان تتحط على الشيك.'
});
