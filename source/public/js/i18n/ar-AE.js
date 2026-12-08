/*
 * fillmycheque - Arabic interface text (United Arab Emirates)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/*
 * Translators: replace the values only, in Emirati Arabic, polite and professional.
 * - Keep every key and every {placeholder}; a placeholder may move within the sentence.
 * - Give all six plural forms (#zero, #one, #two, #few, #many, #other).
 * - No HTML. Western digits (0-9) only.
 * - Keep fillmycheque, Microsoft Authenticator, DELETE and the sign ⚠ as they are.
 * - mail.* security texts must keep their exact meaning. Keep button labels short.
 * A value missing here is shown in English.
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
  'fmt.dur.min#few': '{count} دقائق',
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
  'fmt.words.minutes#few': '{count} دقائق',
  'fmt.words.minutes#many': '{count} دقيقة',
  'fmt.words.minutes#other': '{count} دقيقة',
  'fmt.words.underMinute': 'أقل من دقيقة',

  // --- Error and status messages ---
  // {share} is a percentage such as "85 %"
  'err.allowanceNear': 'استخدمت {share} من حد الحفظ لهذا الشهر. الحفظ يتوقف لما يخلص الحد ويرجع الشهر الجاي، والطباعة تشتغل دايماً.',
  'err.badCode': 'الرمز ما نفع. تأكد من آخر إيميل وحاول مرة ثانية.',
  // {tries} is "2 tries left" (err.badCode.triesLeft)
  'err.badCode.tries': 'الرمز ما نفع. {tries} لهذا الرمز.',
  'err.badCode.triesLeft#zero': 'ما باقي محاولات',
  'err.badCode.triesLeft#one': 'باقي محاولة واحدة',
  'err.badCode.triesLeft#two': 'باقي محاولتين',
  'err.badCode.triesLeft#few': 'باقي {count} محاولات',
  'err.badCode.triesLeft#many': 'باقي {count} محاولة',
  'err.badCode.triesLeft#other': 'باقي {count} محاولة',
  'err.badCredentials': 'الإيميل أو كلمة المرور غير صحيحة.',
  'err.codeCancelled.flow': 'تم إلغاء هذا الرمز بعد محاولات كثيرة. أرسل رمز جديد عشان تحاول مرة ثانية.',
  'err.codeCancelled.signin': 'تم إلغاء هذا الرمز بعد محاولات كثيرة. سجّل الدخول مرة ثانية عشان يوصلك رمز جديد.',
  'err.codeExpired': 'انتهت صلاحية هذا الرمز. الرمز صالح لمدة 5 دقائق.',
  'err.flowExpired.flow': 'انتهى وقت هذي الخطوة. أدخل إيميلك مرة ثانية عشان يوصلك رمز جديد.',
  'err.flowExpired.signin': 'انتهى وقت تسجيل الدخول. أدخل كلمة المرور مرة ثانية عشان يوصلك رمز جديد.',
  'err.invalidInput': 'بعض البيانات غير صحيحة. راجعها وحاول مرة ثانية.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.flow': 'حسابك مقفل لمدة {wait} بسبب محاولات خاطئة كثيرة. أرسلنا لك تنبيه على الإيميل. مب إنت؟ الإيميل يشرح لك كيف تغيّر كلمة المرور.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.signin': 'تسجيل الدخول مقفل لمدة {wait} بسبب محاولات خاطئة كثيرة. أرسلنا لك تنبيه على الإيميل. مب إنت؟ الإيميل يشرح لك كيف تغيّر كلمة المرور.',
  'err.mailUnavailable': 'ما قدرنا نرسل الإيميل الحين. حاول مرة ثانية بعد كم دقيقة.',
  'err.notConfigured': 'الخدمة مب جاهزة بعد. حاول مرة ثانية بعدين.',
  'err.offline': 'إنت غير متصل بالإنترنت. تأكد من الاتصال وحاول مرة ثانية.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.flow': 'محاولات خاطئة كثيرة. حاول مرة ثانية بعد {wait}.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.signin': 'محاولات خاطئة كثيرة. تسجيل الدخول متوقف لمدة {wait}.',
  'err.rateLimited': 'طلبات كثيرة في وقت قصير. انتظر {wait} لو سمحت وحاول مرة ثانية.',
  'err.rateLimited.month': 'استخدمت حد الحفظ الشهري لحسابك. الحفظ يرجع بعد {wait}. الطباعة تشتغل عادي.',
  'err.rateLimited.month.save': 'استخدمت حد الحفظ الشهري لحسابك. الحفظ يرجع بعد {wait}. الطباعة تشتغل عادي. تعديلاتك موجودة ومحفوظة على هذا الجهاز.',
  'err.rateLimited.save': 'طلبات كثيرة في وقت قصير. انتظر {wait} لو سمحت وحاول مرة ثانية. تعديلاتك موجودة ومحفوظة على هذا الجهاز.',
  'err.resendWait': 'انرسل رمز قبل شوي. تقدر تطلب رمز جديد بعد {wait}.',
  'err.server': 'صار خطأ من جهتنا. حاول مرة ثانية بعد دقيقة.',
  'err.servicePaused': 'الحفظ متوقف لين الشهر الجاي (وصلنا للحد المجاني). الطباعة تشتغل عادي وتعديلاتك محفوظة على هذا الجهاز.',
  'err.signedOut': 'تم تسجيل خروجك. سجّل الدخول مرة ثانية عشان تحفظ القوالب. اللي كتبته لا يزال موجود.',
  'err.tooManyCodes': 'طلبت رموز كثيرة. حاول مرة ثانية بعد {wait}.',
  'err.weakPassword': 'كلمة المرور هذي ما تطابق الشروط اللي تحت.',

  // --- Field validation ---
  'field.code': 'أدخل الرمز المكوّن من 6 أرقام اللي في الإيميل.',
  'field.email': 'أدخل بريد إلكتروني صحيح.',
  'field.name': 'أدخل اسمك (لين 60 حرف).',
  'field.note': 'الملاحظة لين 140 حرف.',
  'field.password': 'أدخل كلمة المرور.',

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
  'common.saved': 'تم الحفظ',
  // button
  'common.tryAgain': 'حاول مرة ثانية',

  // --- Passwords ---
  // button that hides the typed password again
  'auth.password.hide': 'إخفاء',
  'auth.password.level.0': 'ضعيفة',
  'auth.password.level.1': 'ضعيفة',
  'auth.password.level.2': 'مقبولة',
  'auth.password.level.3': 'جيدة',
  'auth.password.level.4': 'قوية',
  'auth.password.match': 'كلمتا المرور متطابقتان',
  // screen reader note after a rule that is met
  'auth.password.met': '(متحقق)',
  'auth.password.noMatch': 'كلمتا المرور مب متطابقتين بعد',
  // screen reader note after a rule that is not met
  'auth.password.notMet': '(غير متحقق)',
  'auth.password.ruleEmailName': 'فيها اسم إيميلك',
  // {min} is the minimum length, {n} the number of characters typed
  'auth.password.ruleLength': '{min} أحرف على الأقل ({n})',
  'auth.password.ruleNoEmailName': 'ما فيها اسم إيميلك',
  'auth.password.ruleNotCommon': 'مب كلمة مرور شائعة',
  // button that shows the typed password
  'auth.password.show': 'إظهار',
  // {level} is Weak, Fair, Good or Strong
  'auth.password.strength': 'القوة: {level}',
  'auth.password.strengthNone': 'القوة: -',
  // read by screen readers after Show/Hide
  'auth.password.toggleSuffix': 'كلمة المرور',

  // --- Email code step (sign-in, set-up, reset) ---
  'auth.code.cancelled': 'تم إلغاء الرمز.',
  // screen reader name of the other boxes
  'auth.code.digit': 'الرقم {n} من {total}',
  'auth.code.expired': 'انتهت صلاحية الرمز.',
  // {time} is a countdown such as 4:12
  'auth.code.expiresIn': 'الرمز ينتهي بعد {time}',
  // screen reader name of the first box; {label} is the field label, {total} is 6
  'auth.code.firstDigit': '{label}، الرقم 1 من {total}',
  // label of the six code boxes
  'auth.code.label': 'رمز من 6 أرقام',
  'auth.code.newSent': 'رمز جديد في الطريق. ممكن ياخذ دقيقة؛ شوف مجلد الرسائل غير المرغوب فيها (Spam) بعد.',
  'auth.code.resend': 'إعادة إرسال الرمز',
  // {time} is a countdown such as 0:45
  'auth.code.resendIn': 'إعادة إرسال الرمز بعد {time}',

  // --- Times and devices ---
  // shown when the server could not tell the browser or system
  'device.unknown': 'جهاز غير معروف',
  // {date} is a short date, {time} a clock time, e.g. "7 Dec, 14:32"
  'time.dateTime': '{date}، {time}',
  // {day} is a short date, {time} a clock time
  'time.dayTime': '{day} {time}',
  // a sign-in that is happening now
  'time.now': 'الحين',
  // {time} is a clock time such as 08:10
  'time.today': 'اليوم {time}',
  'time.todayCap': 'اليوم',
  // {time} is a clock time such as 18:20
  'time.yesterday': 'أمس {time}',
  'time.yesterdayCap': 'أمس',

  // --- Profile pages (shared by users and the admin) ---
  // label of the name field
  'profile.name': 'الاسم',
  'profile.noSignins': 'ما في عمليات تسجيل دخول للعرض.',
  // after the password heading, {date} is a short date
  'profile.passwordChanged': 'آخر تغيير {date}',
  // badge next to the current device in the sign-in list
  'profile.thisDevice': 'هذا الجهاز',

  // --- Language switcher ---
  // label of the language select (read by screen readers)
  'lang.label': 'اللغة',

  // --- Page titles (browser tab) ---
  'title.admin': 'المسؤول · fillmycheque',
  'title.adminSetup': 'إعداد المسؤول · fillmycheque',
  'title.adminSignin': 'دخول المسؤول · fillmycheque',
  'title.app': 'طباعة شيك · fillmycheque',
  'title.notFound': 'الصفحة غير موجودة · fillmycheque',
  'title.request': 'طلب الوصول · fillmycheque',
  'title.reset': 'نسيت كلمة المرور · fillmycheque',
  'title.setup': 'إعداد كلمة المرور · fillmycheque',
  'title.signin': 'تسجيل الدخول · fillmycheque',

  // --- Sign-in, request access, set-up and reset pages ---
  // link or button back to the sign-in page
  'auth.backToSignin': 'الرجوع لتسجيل الدخول',
  'auth.code.checkEmail': 'شوف إيميلك',
  // link back to the email step
  'auth.code.differentEmail': 'استخدم إيميل ثاني',
  // button
  'auth.code.sendNew': 'أرسل رمز جديد',
  // button
  'auth.code.verify': 'تحقق',
  'auth.confirmPassword': 'تأكيد كلمة المرور',
  // label of the email field
  'auth.email': 'البريد الإلكتروني',
  'auth.newPassword': 'كلمة المرور الجديدة',
  'auth.passwordLead': 'تقدر تستخدم عبارات مرور طويلة ومسافات (لين 128 حرف).',
  'auth.passwordsDiffer': 'كلمتا المرور مب متطابقتين. اكتب نفس كلمة المرور في الخانتين.',
  'auth.request.doneNote': 'عادةً خلال يوم. ما يحتاج ترسله مرة ثانية.',
  // {email} is the address the person typed
  'auth.request.doneText': 'إذا انقبل الطلب، بيوصلك إيميل على {email} فيه رابط لإعداد كلمة المرور.',
  'auth.request.doneTitle': 'انرسل طلبك للمسؤول',
  'auth.request.lead': 'المالك يوافق على كل شخص بنفسه.',
  'auth.request.name': 'اسمك',
  'auth.request.note': 'ملاحظة قصيرة للمسؤول',
  // button
  'auth.request.submit': 'أرسل الطلب',
  'auth.request.title': 'طلب الوصول',
  // {email} is the address the person typed
  'auth.reset.codeSent': 'إذا في حساب مسجّل بـ {email}، أرسلنا رمز من 6 أرقام.',
  'auth.reset.continue': 'المتابعة إلى fillmycheque',
  'auth.reset.doneText': 'تم تسجيل الخروج من الأجهزة الثانية. أرسلنا لك تأكيد على الإيميل.',
  'auth.reset.doneTitle': 'تم تغيير كلمة المرور',
  'auth.reset.lead': 'أدخل إيميلك وبنرسل لك رمز من 6 أرقام عشان تختار كلمة مرور جديدة.',
  'auth.reset.passwordLead': 'الحفظ يسجّل خروجك من أجهزتك الثانية.',
  'auth.reset.passwordTitle': 'اختر كلمة مرور جديدة',
  // button
  'auth.reset.save': 'حفظ كلمة المرور الجديدة',
  'auth.reset.step1': '1 · الإيميل',
  'auth.reset.step2': '2 · الرمز',
  'auth.reset.step3': '3 · كلمة المرور الجديدة',
  'auth.reset.step4': '4 · تم',
  'auth.reset.title': 'نسيت كلمة المرور',
  // button
  'auth.saveAndSignin': 'حفظ وتسجيل الدخول',
  // button
  'auth.sendCode': 'أرسل الرمز',
  // {link} is the "Forgot password" link
  'auth.setup.already': 'عندك كلمة مرور من قبل؟ {link}',
  // {email} is the address the person typed
  'auth.setup.codeSent': 'إذا {email} موافَق عليه وما عنده كلمة مرور بعد، أرسلنا رمز من 6 أرقام.',
  'auth.setup.codeTitle': 'أدخل الرمز',
  'auth.setup.forgotLink': 'نسيت كلمة المرور',
  'auth.setup.lead': 'تمت الموافقة على وصولك. أدخل إيميلك عشان يوصلك رمز.',
  'auth.setup.passwordTitle': 'اختر كلمة مرور',
  'auth.setup.title': 'إعداد كلمة المرور',
  // {email} is the masked address, e.g. a•••@example.com
  'auth.signin.codeSent': 'أرسلنا رمز من 6 أرقام إلى {email}. ممكن ياخذ دقيقة؛ شوف مجلد Spam بعد.',
  'auth.signin.forgot': 'نسيت كلمة المرور؟',
  'auth.signin.lead': 'سجّل الدخول بإيميلك وكلمة المرور. بعدها بنرسل لك رمز من 6 أرقام على الإيميل.',
  // {link} is the "Request access" link
  'auth.signin.newHere': 'جديد هنا؟ {link}',
  'auth.signin.notice.deleted': 'تم حذف حسابك وكل بياناته. وانمسحت صورك ومسوداتك على هذا الجهاز بعد.',
  'auth.signin.notice.loggedOutAll': 'تم تسجيل خروجك من كل الأجهزة.',
  'auth.signin.password': 'كلمة المرور',
  'auth.signin.privacy': 'اسم المستفيد والمبلغ والتاريخ اللي تكتبها ما تطلع أبداً من جهازك.',
  'auth.signin.requestAccess': 'اطلب الوصول',
  // button
  'auth.signin.submit': 'تسجيل الدخول',
  // button
  'auth.signin.verify': 'تحقق وسجّل الدخول',
  // step indicator, e.g. "Step 1 of 2"
  'auth.step': 'الخطوة {n} من {total}',
  // stands in for the address until the page fills it in
  'auth.thisEmail': 'هذا الإيميل',

  // --- Page not found ---
  'notFound.signin': 'روح لتسجيل الدخول',
  'notFound.text': 'الصفحة اللي طلبتها غير موجودة أو انتقلت.',
  'notFound.title': 'الصفحة غير موجودة',

  // --- Admin messages ---
  // {share} is a percentage such as "85 %"
  'admin.err.allowanceNear': 'تغييرات الدعم استخدمت {share} من حد الحفظ الشهري للمسؤول. حفظ المستخدمين لقوالبهم ما يتأثر.',
  // {tip} is the clock tip
  'admin.err.badCode': 'الرمز ما نفع. {tip}',
  'admin.err.badCode.setup': 'الرمز ما نفع. تأكد إن وقت التلفون مضبوط تلقائياً.',
  // {tries} is "2 tries left", {tip} the clock tip
  'admin.err.badCode.tries': 'الرمز ما نفع. {tries} قبل القفل لمدة 15 دقيقة. {tip}',
  'admin.err.badCredentials.forgot': 'البيانات ما نفعت. تأكد من الإيميل ورمز تطبيق المصادقة ورمز الاسترداد.',
  'admin.err.badCredentials.setup': 'رمز الإعداد أو إيميل المسؤول غير صحيح.',
  'admin.err.badPassword': 'كلمة المرور الحالية غير صحيحة.',
  'admin.err.clockTip': 'نصيحة: تأكد إن ساعة التلفون مضبوطة تلقائياً.',
  'admin.err.confirmMismatch': 'الإيميل اللي كتبته ما يطابق إيميل هذا المستخدم.',
  'admin.err.confirmRequired': 'حط علامة على «أفهم إن نسخته الحالية بتنستبدل» عشان تستبدلها.',
  'admin.err.conflict': 'المستخدم حفظ هذا القالب في نفس الوقت. أعد تحميله عشان تشوف نسخته، وبعدين سوّ تعديلك مرة ثانية.',
  'admin.err.editNotAllowed': 'المستخدم ما يسمح للمسؤول يعدّل المواضع والأحجام.',
  'admin.err.emailTaken': 'هذا الإيميل له حساب أو طلب من قبل.',
  'admin.err.flowExpired': 'انتهى وقت تسجيل الدخول. أدخل كلمة المرور مرة ثانية.',
  'admin.err.flowExpired.forgot': 'انتهى وقت هذي الخطوة. ابدأ إعادة تعيين كلمة المرور من جديد.',
  'admin.err.flowExpired.setup': 'انتهى وقت خطوة الإعداد. ابدأ من جديد من رمز الإعداد.',
  'admin.err.invalidPhoto': 'ما قدرنا نقرأ هذي الصورة. استخدم JPG أو PNG؛ بيتم تصغيرها إلى 400 KB.',
  'admin.err.invalidState': 'هذا المستخدم تغيّر في نفس الوقت (يمكن في تبويب ثاني). تم تحديث القائمة.',
  // {wait} is a short duration
  'admin.err.locked': 'تسجيل الدخول مقفل لمدة {wait} بسبب محاولات خاطئة كثيرة.',
  'admin.err.nameTaken': 'المستخدم عنده قالب بنفس الاسم.',
  'admin.err.notFound': 'هذا العنصر ما عاد موجود. تم تحديث القائمة.',
  'admin.err.photoNotAllowed': 'المستخدم ما يسمح للمسؤول يشوف صورة الشيك أو يستبدلها.',
  'admin.err.photoNotOnline': 'المستخدم محتفظ بهذي الصورة على جهازه بس، فما في نسخة في الحساب تنستبدل.',
  // {wait} is a wait in words
  'admin.err.rateLimited.kept': 'طلبات كثيرة في وقت قصير. انتظر {wait} لو سمحت وحاول مرة ثانية. اللي أدخلته لا يزال موجود.',
  // {wait} is a wait in words
  'admin.err.rateLimited.month': 'تغييرات الدعم استخدمت حد الحفظ الشهري للمسؤول. ترجع بعد {wait}. تعديلاتك لا تزال في المحرر؛ ما تغيّر شي عند المستخدم.',
  'admin.err.servicePaused': 'الحفظ متوقف لين الشهر الجاي لأن حد التخزين الشهري قارب يخلص. تعديلاتك لا تزال في المحرر؛ ما تغيّر شي عند المستخدم.',
  'admin.err.setupClosed': 'الإعداد مقفل. حساب المسؤول معدّ من قبل.',
  'admin.err.signedOut': 'تم تسجيل خروجك. سجّل الدخول مرة ثانية عشان تكمّل.',
  'admin.err.stepupCancelled': 'تم الإلغاء. ما تغيّر شي.',
  'admin.err.stepupRequired': 'هذا يحتاج رمز جديد من Microsoft Authenticator.',
  'admin.err.supportNotStarted': 'انتهى وضع الدعم. افتح قوالب المستخدم مرة ثانية من المستخدمين.',
  'admin.err.templateLimit': 'المستخدم عنده 20 قالب. استبدل واحد بدل ما تحفظ نسخة جديدة.',
  'admin.err.tooLarge': 'الصورة كبيرة حتى بعد التصغير. اختر صورة ثانية.',
  'admin.err.userLimit': 'وصلت للحد الأقصى للمستخدمين. احذف حساب قبل ما تضيف حساب ثاني.',
  'admin.field.code': 'أدخل الرمز المكوّن من 6 أرقام من Microsoft Authenticator.',
  'admin.field.email': 'أدخل بريد إلكتروني صحيح.',
  'admin.field.fields': 'أحد المواضع برا النطاق المسموح.',
  'admin.field.name': 'أدخل اسم (لين 60 حرف).',
  'admin.field.newEmail': 'أدخل بريد إلكتروني جديد صحيح، مختلف عن الحالي.',
  'admin.field.note': 'الملاحظة لين 200 حرف.',
  'admin.field.nudge': 'الإزاحة لازم تكون بين -20 و20 مم.',
  'admin.field.password': 'أدخل كلمة المرور.',
  'admin.field.recoveryCode': 'أدخل رمز استرداد بالشكل XXXX-XXXX.',
  'admin.field.token': 'أدخل رمز الإعداد.',

  // --- Admin recovery codes ---
  'admin.codes.copied': 'تم النسخ. الصقها في مدير كلمات المرور.',
  // button
  'admin.codes.copy': 'نسخ',
  'admin.codes.copyFailed': 'ما قدرنا ننسخ هنا. استخدم تنزيل .txt أو طباعة بدالها.',
  // button
  'admin.codes.download': 'تنزيل .txt',
  'admin.codes.downloadLink': 'تنزيل',
  // {file} is the file name
  'admin.codes.downloaded': 'تم تنزيل {file}. انقله لمكان آمن.',
  'admin.codes.eachOnce': 'كل رمز يشتغل مرة واحدة.',
  // {date} is yyyy-mm-dd
  'admin.codes.fileCreated': 'تاريخ الإنشاء {date}',
  'admin.codes.fileLine1': 'كل رمز يشتغل مرة واحدة. احفظ هذا الملف في مكان آمن وخاص.',
  'admin.codes.fileLine2': 'استخدم رمز لتسجيل الدخول لما يكون تلفونك مب وياك، أو مع',
  'admin.codes.fileLine3': 'رمز تطبيق المصادقة لإعادة تعيين كلمة مرور المسؤول.',
  // first line of the downloaded file
  'admin.codes.fileTitle': 'fillmycheque - رموز استرداد المسؤول',
  // {n} codes left of {total}
  'admin.codes.left': 'تم استخدام رمز استرداد. باقي عندك {n} من {total}.',
  // {n} codes left of {total}, 3 or fewer
  'admin.codes.leftLow': 'تم استخدام رمز استرداد. باقي عندك {n} من {total}. سوّ رموز جديدة من ملفك الشخصي قريب.',
  'admin.codes.listLabel': 'رموز الاسترداد',
  'admin.codes.oldGone': 'رموزك القديمة ما عادت تشتغل.',
  'admin.codes.once': 'تنعرض مرة واحدة بس.',
  // button
  'admin.codes.print': 'طباعة',
  'admin.codes.printTitle': 'fillmycheque - رموز استرداد المسؤول. كل رمز يشتغل مرة واحدة. احفظ هذي الصفحة في مكان آمن.',
  'admin.codes.saved': 'حفظتها في مكان آمن',

  // --- Admin sign-in and console ---
  'admin.audit.action': 'الإجراء',
  'admin.audit.allUsers': 'كل المستخدمين',
  'admin.audit.caption': 'أحداث السجل',
  // button
  'admin.audit.clear': 'مسح الفلاتر',
  'admin.audit.details': 'التفاصيل',
  'admin.audit.filters': 'الفلاتر',
  'admin.audit.lead': 'كل إجراءات المسؤول وعمليات تسجيل الدخول، الأحدث أولاً. للقراءة فقط؛ ما فيه أي رموز أو كلمات مرور أو نص من الشيكات.',
  // pager button, newer entries
  'admin.audit.newer': 'الأحدث',
  // pager button, older entries
  'admin.audit.older': 'الأقدم',
  'admin.audit.template': 'القالب',
  'admin.audit.time': 'الوقت',
  'admin.audit.title': 'سجل التدقيق',
  'admin.audit.user': 'المستخدم',
  // {admin} is the "Admin" tag
  'admin.brand': 'fillmycheque {admin}',
  // label of the code boxes
  'admin.codeFromApp': 'رمز من 6 أرقام من Microsoft Authenticator',
  'admin.confirmNewPassword': 'تأكيد كلمة المرور الجديدة',
  'admin.email': 'إيميل المسؤول',
  'admin.forgot.codeLabel': 'رمز Microsoft Authenticator',
  'admin.forgot.lead': 'ما نستخدم الإيميل هنا. أثبت إنه إنت بالاثنين:',
  'admin.forgot.note': 'يستهلك رمز الاسترداد هذا؛ ويتم تسجيل الخروج من الجلسات الثانية.',
  'admin.forgot.recovery': 'رمز استرداد واحد',
  // button
  'admin.forgot.submit': 'المتابعة لكلمة المرور الجديدة',
  'admin.forgot.title': 'المسؤول · نسيت كلمة المرور',
  'admin.loggedOut': 'تم تسجيل خروجك.',
  // button
  'admin.logout': 'تسجيل الخروج',
  'admin.meters.label': 'الاستخدام',
  'admin.nav.analytics': 'الإحصائيات',
  'admin.nav.audit': 'سجل التدقيق',
  'admin.nav.label': 'المسؤول',
  'admin.nav.profile': 'الملف الشخصي',
  'admin.nav.users': 'المستخدمين',
  'admin.nav.workspace': 'شيكاتي',
  // read by screen readers after "My cheques"
  'admin.nav.workspaceNote': '(يفتح صفحة الطباعة)',
  'admin.newpw.lead': 'بيتم تسجيل دخولك على هذا الجهاز. وبيتم تسجيل الخروج من جلسات المسؤول الثانية.',
  'admin.newpw.title': 'اختر كلمة مرور جديدة للمسؤول',
  'admin.passwordReset': 'تم تغيير كلمة المرور. وتم تسجيل الخروج من الجلسات الثانية.',
  'admin.passwordsDiffer': 'كلمتا المرور مب متطابقتين.',
  'admin.profile.openFailed': 'ما قدرنا نفتح الملف الشخصي الحين. أعد تحميل الصفحة وحاول مرة ثانية.',
  'admin.session.endAlert': 'جلسة المسؤول بتنتهي قريب (الحد 4 ساعات).',
  // {time} is the time left
  'admin.session.endWarn': 'جلسة المسؤول بتنتهي بعد {time} (الحد 4 ساعات). خلّص اللي تسويه؛ بتحتاج تسجّل الدخول مرة ثانية.',
  // {time} is the time left, e.g. "3 h 12 min"
  'admin.session.endsIn': 'الجلسة تنتهي بعد {time}',
  'admin.session.idleAlert': 'بيتم تسجيل خروجك قريب لأنه ما في أي نشاط من فترة.',
  // {time} is the time left
  'admin.session.idleWarn': 'بيتم تسجيل خروجك بعد {time} لأنه ما في أي نشاط من فترة.',
  'admin.session.underMinute': 'أقل من دقيقة',
  // keep “fillmycheque · admin” as it is: it is the name shown in the app
  'admin.signin.codeLead': 'افتح التطبيق ودوّر على “fillmycheque · admin”. الرموز تتغير كل 30 ثانية.',
  'admin.signin.codeTitle': 'أدخل الرمز المكوّن من 6 أرقام من Microsoft Authenticator',
  'admin.signin.lead': 'سجّل الدخول بإيميل المسؤول وكلمة المرور، وبعدها رمز من Microsoft Authenticator.',
  'admin.signin.recoveryCode': 'رمز الاسترداد',
  'admin.signin.recoveryLead': 'اكتب واحد من رموز الاسترداد اللي حفظتها لما أعددت تطبيق المصادقة.',
  'admin.signin.recoveryTitle': 'استخدم رمز استرداد',
  'admin.signin.recoveryWarn': 'كل رمز استرداد يشتغل مرة واحدة. بعد تسجيل الدخول بتشوف كم باقي من الـ 10؛ استبدل تطبيق المصادقة أو سوّ رموز جديدة من ملفك الشخصي.',
  'admin.signin.sessionNote': 'جلسات المسؤول تنتهي بعد 4 ساعات، أو بعد 30 دقيقة بدون نشاط.',
  // button
  'admin.signin.submit': 'تسجيل الدخول كمسؤول',
  'admin.signin.useCode': 'استخدم رمز تطبيق المصادقة بدالها',
  'admin.signin.useRecovery': 'التلفون مب وياك؟ استخدم رمز استرداد بداله',
  'admin.skip': 'انتقل للمحتوى',
  // button
  'admin.staySignedIn': 'خلّني مسجّل الدخول',
  'admin.stepup.action.approve': 'الموافقة',
  'admin.stepup.action.block': 'الحظر',
  'admin.stepup.action.email': 'تغيير الإيميل',
  'admin.stepup.action.invite': 'دعوة شخص',
  'admin.stepup.action.other': 'هذا الإجراء',
  'admin.stepup.action.remove': 'حذف مستخدم',
  'admin.stepup.action.support': 'فتح وضع الدعم',
  'admin.stepup.action.unblock': 'رفع الحظر',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.text': '{action} يحتاج رمز جديد من Microsoft Authenticator.',
  // {action} is one of the admin.stepup.action texts, {min} is a short duration such as "23 min"
  'admin.stepup.textAge': '{action} يحتاج رمز جديد من Microsoft Authenticator (آخر رمز كان قبل {min}).',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.textUnderMinute': '{action} يحتاج رمز جديد من Microsoft Authenticator (آخر رمز كان قبل أقل من دقيقة).',
  'admin.stepup.title': 'أكّد إنه إنت',
  'admin.stepup.tryLater': 'ألغِ وحاول مرة ثانية بعدين.',
  'admin.support.bannerLabel': 'وضع الدعم',
  // tag after the brand name
  'admin.tag': 'المسؤول',
  // button
  'admin.users.inviteButton': '+ دعوة بالإيميل',
  'admin.users.tabsLabel': 'قوائم المستخدمين',
  'admin.users.title': 'المستخدمين',
  // screen reader name of the logo link
  'admin.wordmarkLabel': 'fillmycheque المسؤول، المستخدمين',

  // --- Admin setup page ---
  'adminSetup.account': 'الحساب',
  'adminSetup.backToQr': 'الرجوع لرمز QR',
  'adminSetup.before': 'قبل ما تبدأ',
  // {admin} is the "Admin" tag
  'adminSetup.brand': 'إعداد fillmycheque {admin}',
  'adminSetup.checking': 'جاري التحقق من الإعداد…',
  'adminSetup.closedText': 'حساب المسؤول معدّ من قبل، أو ما في رمز إعداد مضبوط.',
  'adminSetup.closedTitle': 'الإعداد مقفل.',
  'adminSetup.codesTitle': 'احفظ رموز الاسترداد',
  // button
  'adminSetup.confirm': 'تأكيد',
  'adminSetup.confirmLead': 'أدخل الرمز المكوّن من 6 أرقام اللي يظهر الحين في التطبيق.',
  'adminSetup.confirmTitle': 'تأكد إنه يشتغل',
  'adminSetup.emailHint': 'العنوان المضبوط كـ ADMIN_EMAIL في إعدادات الخادم.',
  // button
  'adminSetup.finish': 'إنهاء',
  'adminSetup.goSignin': 'روح لدخول المسؤول',
  'adminSetup.key': 'المفتاح',
  'adminSetup.lead': 'إعداد لمرة واحدة لحساب المسؤول مع Microsoft Authenticator. خلّ تلفونك جاهز.',
  'adminSetup.manualToggle': 'ما تقدر تمسح؟ أدخل الرمز يدوياً',
  'adminSetup.newPassword': 'كلمة مرور المسؤول الجديدة',
  'adminSetup.qrLabel': 'رمز QR لإضافة fillmycheque admin إلى Microsoft Authenticator',
  // {app} is "Microsoft Authenticator"
  'adminSetup.scan1': 'افتح {app}',
  // {plus} is the + button, {other} the menu entry
  'adminSetup.scan2': 'اضغط {plus} ← {other}',
  'adminSetup.scan3': 'امسح رمز QR هذا',
  // button
  'adminSetup.scanNext': 'أضفته – التالي',
  // menu entry in the authenticator app; use the wording the app shows in this language
  'adminSetup.scanOther': 'حساب آخر (Google، Facebook، إلخ)',
  'adminSetup.scanTitle': 'أضف هذا الموقع للتطبيق',
  'adminSetup.timeBased': 'حسب الوقت',
  'adminSetup.token': 'رمز الإعداد',
  'adminSetup.type': 'النوع',
  'adminSetup.wrongTip': 'الرمز غلط؟ تأكد إن وقت التلفون مضبوط تلقائياً.',

  // --- Admin usage meters ---
  'admin.meters.emails': 'إيميلات اليوم',
  // {limit} emails a day, {reserve} kept for codes
  'admin.meters.emailsNote': 'عند {limit}، الإيميلات تتوقف لين باكر. آخر {reserve} محجوزة لرموز تسجيل دخول المستخدمين.',
  'admin.meters.emailsUnknown': 'خدمة الإيميل ما ردّت، فعدد اليوم غير معروف.',
  'admin.meters.full': 'وصل للحد',
  // {used} of {limit}, e.g. "12 / 100"
  'admin.meters.ofLimit': '{used} / {limit}',
  // {used} of {limit}, approximately
  'admin.meters.ofLimitApprox': '{used} / {limit} (تقريباً)',
  'admin.meters.over': '(فوق 80%)',
  // a count of an unknown value
  'admin.meters.unknown': 'غير معروف',
  'admin.meters.writes': 'عمليات الكتابة في Blob هذا الشهر',
  // {limit} writes a month
  'admin.meters.writesNote': 'عند {limit}، الحفظ يتوقف لين الشهر الجاي (بدون فاتورة). الطباعة تشتغل عادي.',

  // --- Admin users ---
  // button
  'admin.users.approve': 'موافقة',
  'admin.users.approved': 'تمت الموافقة على {email}. أرسلنا له رابط على الإيميل عشان يعدّ كلمة المرور.',
  'admin.users.approvedNoMail': 'تمت الموافقة على {email}، بس ما قدرنا نرسل إيميل رابط الإعداد. اطلب منه يفتح الموقع ويختار «إعداد».',
  'admin.users.aria.approve': 'موافقة على {email}',
  'admin.users.aria.block': 'حظر {email}',
  'admin.users.aria.changeEmail': 'تغيير إيميل {email}',
  'admin.users.aria.open': 'فتح قوالب {email}',
  'admin.users.aria.reject': 'رفض {email}',
  'admin.users.aria.remove': 'حذف {email}',
  'admin.users.aria.unblock': 'رفع الحظر عن {email}',
  'admin.users.aria.view': 'عرض قوالب {email}',
  // button
  'admin.users.block': 'حظر',
  'admin.users.blockActive': 'بيتم تسجيل خروجه من كل مكان فوراً وما يقدر يسجّل الدخول لين ترفع الحظر. قوالبه تبقى محفوظة.',
  'admin.users.blockPending': 'طلبه ينتقل للمحظورين وما يقدر يطلب مرة ثانية بهذا الإيميل لين ترفع الحظر. ومثل أي طلب، ينحذف بعد 30 يوم من تقديمه.',
  'admin.users.blockTitle': 'حظر {email}؟',
  'admin.users.blocked': 'تم حظر {email}.',
  'admin.users.caption.active': 'المستخدمين النشطين',
  'admin.users.caption.blocked': 'المستخدمين المحظورين',
  'admin.users.caption.pending': 'المستخدمين قيد الانتظار',
  'admin.users.changeEmail': 'تغيير الإيميل',
  // button
  'admin.users.changeEmailMenu': 'تغيير الإيميل…',
  'admin.users.changeEmailNote': 'بيتم تسجيل خروجه من كل مكان، والعنوانين يوصلهم إيميل عن التغيير. يسجّل الدخول بالعنوان الجديد وكلمة المرور الحالية.',
  'admin.users.col.actions': 'الإجراءات',
  'admin.users.col.email': 'البريد الإلكتروني',
  'admin.users.col.lastSignin': 'آخر تسجيل دخول',
  'admin.users.col.name': 'الاسم',
  'admin.users.col.note': 'الملاحظة',
  'admin.users.col.perms': 'يسمح للمسؤول…',
  'admin.users.col.requested': 'تاريخ الطلب',
  'admin.users.col.templates': 'القوالب',
  'admin.users.currentEmail': 'الإيميل الحالي: {email}',
  'admin.users.emailChanged': 'تم تغيير الإيميل من {from} إلى {to}.',
  'admin.users.empty.active': 'ما في مستخدمين نشطين بعد. وافق على طلب أو ادعُ شخص بالإيميل.',
  'admin.users.empty.blocked': 'ما في أحد محظور.',
  'admin.users.empty.pending': 'ما في طلبات بالانتظار. طلبات الوصول الجديدة تظهر هنا.',
  // label of the select that chooses the language of the invitation email
  'admin.users.inviteLang': 'لغة الإيميل',
  'admin.users.inviteNote': 'حسابه يصير نشط على طول. بنرسل له رابط على الإيميل عشان يعدّ كلمة المرور.',
  // button
  'admin.users.inviteSubmit': 'إرسال الدعوة',
  'admin.users.inviteTitle': 'دعوة بالإيميل',
  'admin.users.invited': 'انرسلت الدعوة إلى {email}.',
  'admin.users.invitedNoMail': 'تم إنشاء حساب لـ {email}، بس ما قدرنا نرسل إيميل الدعوة. اطلب منه يفتح الموقع ويختار «إعداد».',
  'admin.users.newEmail': 'الإيميل الجديد',
  // button
  'admin.users.openTemplates': 'فتح القوالب',
  'admin.users.perm.canEdit': 'يقدر يعدّل المواضع والأحجام',
  'admin.users.perm.canPhoto': 'يقدر يشوف الصورة ويستبدلها',
  'admin.users.perm.cannotEdit': 'ما يقدر يعدّل المواضع والأحجام',
  'admin.users.perm.cannotPhoto': 'ما يقدر يشوف الصورة',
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
  'admin.users.rejectText': 'بينحذف الطلب من {email}. وما بينرسل أي إيميل.',
  'admin.users.rejectTitle': 'رفض هذا الطلب؟',
  'admin.users.rejected': 'تم رفض الطلب من {email}.',
  // button
  'admin.users.removeMenu': 'حذف…',
  // button
  'admin.users.removeSubmit': 'حذف المستخدم وكل البيانات',
  'admin.users.removeTitle': 'حذف {email}؟',
  'admin.users.removeType': 'اكتب إيميله للتأكيد',
  'admin.users.removeTypeHint': 'اكتب: {email}',
  'admin.users.removeWarn': 'كل بياناته بتنحذف: الحساب، وكل القوالب، والصور المحفوظة في الحساب، وقائمة النشاط. ما تقدر تتراجع عن هذا.',
  'admin.users.removed': 'تم حذف {email} وكل بياناته.',
  'admin.users.tab.active': 'النشطين',
  'admin.users.tab.blocked': 'المحظورين',
  'admin.users.tab.pending': 'قيد الانتظار',
  // tab name with its count, e.g. "Pending (2)"
  'admin.users.tabLabel': '{name} ({count})',
  // button
  'admin.users.unblock': 'رفع الحظر',
  'admin.users.unblocked': 'تم رفع الحظر عن {email}. يقدر يسجّل الدخول مرة ثانية.',
  'admin.users.unblockedPending': 'تم رفع الحظر عن {email}. طلبه رجع لقائمة الانتظار عشان توافق عليه أو ترفضه.',
  // button
  'admin.users.viewOnly': 'عرض فقط',

  // --- Stored audit and activity details ---
  'detail.accessRestored': 'تمت استعادة الوصول',
  'detail.accountDeleted': 'تم حذف الحساب وكل بياناته',
  'detail.addedFrom': 'انضاف كقالب جديد من «{name}»: {changes}',
  'detail.adminSetUp': 'تم إعداد حساب المسؤول بتطبيق مصادقة',
  // automatic text size
  'detail.auto': 'تلقائي',
  // a field and the axis X or Y, e.g. "Date X"
  'detail.axis': '{field} {axis}',
  // one position change, e.g. "Date X 12 → 13"
  'detail.change': '{what} {from} ← {to}',
  'detail.changedOnProfile': 'تم التغيير من صفحة الملف الشخصي',
  'detail.deletedByOwner': 'تم حذف الحساب من صاحبه',
  'detail.digest': 'انرسل الملخص اليومي: {count} قيد الانتظار، {newCount} جديد',
  'detail.field.date': 'التاريخ',
  'detail.field.figures': 'المبلغ',
  'detail.field.nudge': 'الطباعة كاملة',
  'detail.field.payee': 'المستفيد',
  'detail.field.words1': 'المبلغ كتابةً',
  'detail.field.words2': 'المبلغ كتابةً السطر 2',
  'detail.freshCode': 'تم استخدام رمز جديد من تطبيق المصادقة',
  'detail.freshCodeNoMail': 'تم استخدام رمز جديد من تطبيق المصادقة؛ ما قدرنا نرسل إيميل الموافقة',
  // {changes} lists the position changes
  'detail.fromTemplate': 'من «{name}»: {changes}',
  'detail.invitationSent': 'انرسلت الدعوة',
  'detail.inviteNotSent': 'تم إنشاء الحساب؛ ما قدرنا نرسل إيميل الدعوة',
  'detail.newRecoveryCodes': 'رموز استرداد جديدة؛ القديمة ما عادت تشتغل',
  'detail.noChanges': 'ما في تغييرات على المواضع',
  'detail.openedInSupport': 'انفتح في وضع الدعم',
  'detail.passwordRecovery': 'كلمة المرور + رمز الاسترداد',
  'detail.passwordTotp': 'كلمة المرور + تطبيق المصادقة',
  'detail.photoNotAllowed': 'الصورة ما انحمّلت (غير مسموح)',
  'detail.photoReplaced': 'تم استبدال صورة الشيك',
  'detail.photoViewed': 'تم عرض صورة الشيك',
  'detail.previousAddress': 'العنوان السابق {email}؛ تم تسجيل الخروج من كل مكان',
  'detail.purge': 'التنظيف اليومي: {pending} طلبات قيد الانتظار، {prev} نسخ محفوظة، {otp} سجلات رموز، {audit} أحداث تدقيق، {orphans} ملفات لحسابات محذوفة',
  'detail.recoveryForReset': 'انستخدم لإعادة تعيين كلمة المرور',
  'detail.recoveryForSignin': 'انستخدم لتسجيل الدخول',
  'detail.recoveryForTotp': 'انستخدم لاستبدال تطبيق المصادقة',
  'detail.replacedPhoto': 'استبدل صورة الشيك لـ «{name}»',
  'detail.requestDeclined': 'تم رفض طلب الوصول',
  'detail.resetWithFactors': 'إعادة تعيين بتطبيق المصادقة ورمز الاسترداد',
  // between two changes
  'detail.separator': '؛ ',
  'detail.signedOutAllDevices': 'تم تسجيل الخروج من كل الأجهزة',
  'detail.signedOutEverywhere': 'تم تسجيل الخروج من كل مكان',
  // text size of a field, e.g. "Amount size"
  'detail.size': 'حجم {field}',
  'detail.supportEnded': 'انتهت جلسة الدعم',
  'detail.supportEndedUser': 'المسؤول خلّص مساعدتك في قوالبك',
  'detail.supportStartedUser': 'المسؤول فتح قوالبك عشان يساعدك',
  'detail.supportSwitched': 'انتهت ببدء دعم لمستخدم ثاني',
  'detail.totpReplaced': 'تم استبدال تطبيق المصادقة',
  'detail.viewedPhoto': 'عرض صورة الشيك لـ «{name}»',
  'detail.viewedTemplate': 'عرض القالب «{name}»',

  // --- Admin audit log ---
  'admin.audit.a.adminLocked': 'دخول المسؤول متوقف أو مقفل',
  'admin.audit.a.adminLogoutAll': 'المسؤول سجّل خروج من كل مكان',
  'admin.audit.a.adminPassword': 'تغيير كلمة مرور المسؤول',
  'admin.audit.a.adminSetup': 'إعداد حساب المسؤول',
  'admin.audit.a.adminSignin': 'دخول المسؤول',
  'admin.audit.a.approved': 'موافقة على مستخدم',
  'admin.audit.a.blocked': 'حظر مستخدم',
  'admin.audit.a.deletedSelf': 'المستخدم حذف حسابه',
  'admin.audit.a.digest': 'انرسل الملخص اليومي',
  'admin.audit.a.emailChanged': 'تغيير إيميل مستخدم',
  'admin.audit.a.invited': 'دعوة مستخدم',
  'admin.audit.a.overwrote': 'استبدال قالب',
  'admin.audit.a.purge': 'التنظيف اليومي',
  'admin.audit.a.recoveryNew': 'رموز استرداد جديدة',
  'admin.audit.a.recoveryUsed': 'استخدام رمز استرداد',
  'admin.audit.a.rejected': 'رفض طلب',
  'admin.audit.a.removed': 'حذف مستخدم',
  'admin.audit.a.replacedPhoto': 'استبدال صورة',
  'admin.audit.a.reverted': 'المستخدم تراجع عن تغيير المسؤول',
  'admin.audit.a.savedNew': 'حفظ نسخة جديدة',
  'admin.audit.a.supportEnded': 'إنهاء وضع الدعم',
  'admin.audit.a.supportStarted': 'بدء وضع الدعم',
  'admin.audit.a.totpReplaced': 'استبدال تطبيق المصادقة',
  'admin.audit.a.unblocked': 'رفع الحظر عن مستخدم',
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
  'admin.audit.noEvents': 'ما في أحداث تطابق هذي الفلاتر.',
  'admin.audit.noOlder': 'ما في أحداث أقدم.',
  // {note} is the admin's note
  'admin.audit.note': 'ملاحظة «{note}»',
  // {from} and {to} are entry numbers
  'admin.audit.showing': 'عرض {from}–{to}، الأحدث أولاً',
  // tag before support actions
  'admin.audit.supportTag': 'الدعم',
  // action filter entry, e.g. "Support: Viewed photo"
  'admin.audit.tagged': '{tag}: {label}',

  // --- Main app: text positions ---
  // screen reader name of a − button, e.g. "Date, Across X: minus 0.5 mm"
  'app.pos.aria.minus': '{field}، {what}: ناقص {step} {unit}',
  // screen reader name of a + button
  'app.pos.aria.plus': '{field}، {what}: زائد {step} {unit}',
  // screen reader name, {field} is the row label
  'app.pos.aria.pt': '{field}، حجم النص بالنقاط (فاضي = تلقائي)',
  // screen reader name, {field} is the row label
  'app.pos.aria.x': '{field}، أفقي (X) بالمليمتر',
  // screen reader name, {field} is the row label
  'app.pos.aria.y': '{field}، عمودي (Y) بالمليمتر',
  // automatic size, {n} is the size in use
  'app.pos.autoValue': 'تلقائي ({n})',
  // button
  'app.pos.backToAuto': 'رجوع للحجم التلقائي',
  // badge
  'app.pos.changedByAdmin': 'عدّله المسؤول',
  'app.pos.kept': 'تم الاحتفاظ بالقيمة السابقة.',
  'app.pos.label.date': 'التاريخ',
  'app.pos.label.figures': 'المبلغ بالأرقام (الخانة)',
  'app.pos.label.payee': 'اسم المستفيد',
  'app.pos.label.words1': 'المبلغ كتابةً – السطر 1',
  'app.pos.label.words2': 'المبلغ كتابةً – السطر 2',
  'app.pos.locked': '🔒 مقفل – حط علامة للتعديل',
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
  'app.pos.rangeX': 'الأفقي (X) لازم يكون بين {min} و{max} مم.',
  // {min} and {max} in mm
  'app.pos.rangeY': 'العمودي (Y) لازم يكون بين {min} و{max} مم.',
  'app.pos.sameAsLine1': 'نفس السطر 1',
  'app.pos.short.date': 'التاريخ',
  'app.pos.short.figures': 'المبلغ',
  // the shift of the whole print
  'app.pos.short.nudge': 'الإزاحة',
  'app.pos.short.payee': 'المستفيد',
  'app.pos.short.words1': 'المبلغ كتابةً 1',
  'app.pos.short.words2': 'المبلغ كتابةً 2',
  'app.pos.showAll': 'عرض الكل',
  'app.pos.showOne': 'عرض واحد',
  'app.pos.sizeSameAsLine1': 'حجم النص: نفس السطر 1',
  'app.pos.stepPt': 'الحجم نقطة',
  'app.pos.stepX': 'أفقي X',
  'app.pos.stepY': 'عمودي Y',
  'app.pos.unlocked': '🔓 مفتوح – جاري التعديل',

  // --- Common ---
  // character counter, e.g. "22 / 200"
  'common.counter': '{n} / {max}',
  'common.done': 'تم',

  // --- Main app: templates ---
  'app.tpl.addedByAdmin': 'أضافه المسؤول',
  // {name} is the quoted template name in bold
  'app.tpl.adminAdded': 'المسؤول أضاف {name}. اطبع صفحة تجريبية على ورقة عادية قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminAddedOn': 'المسؤول أضاف {name} بتاريخ {date}. اطبع صفحة تجريبية على ورقة عادية قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminChanged': 'المسؤول عدّل {name}. اطبع صفحة تجريبية على ورقة عادية قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminChangedOn': 'المسؤول عدّل {name} بتاريخ {date}. اطبع صفحة تجريبية على ورقة عادية قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.adminSaved': 'المسؤول حفظ «{name}» {when}.',
  'app.tpl.aria.delete': 'حذف {name}',
  'app.tpl.aria.rename': 'إعادة تسمية {name}',
  'app.tpl.aria.revert': 'التراجع عن تغيير المسؤول على {name}',
  'app.tpl.aria.use': 'استخدام {name}',
  'app.tpl.cantLoad': 'ما نقدر نحمّل قوالبك الحين.',
  'app.tpl.conflictHint': 'إعادة التحميل تلغي تعديلاتك غير المحفوظة. الحفظ كنسخة يحتفظ بالاثنين.',
  'app.tpl.conflictTitle': 'هذا القالب تغيّر من بعد ما فتحته',
  // suggested name of a copy
  'app.tpl.copyName': '{name} (نسخة)',
  'app.tpl.create': 'إنشاء',
  'app.tpl.created': 'تم إنشاء «{name}». اطبع صفحة تجريبية على ورقة عادية، وعدّل إذا احتجت، وبعدين احفظ.',
  // {date} and {time} of a save
  'app.tpl.dateAt': '{date} الساعة {time}',
  // suggested name of a new template
  'app.tpl.defaultName': 'شيكي',
  'app.tpl.delete': 'حذف',
  'app.tpl.deleteText': 'بتنحذف مواضعه وأي صورة محفوظة وياه.',
  'app.tpl.deleteTitle': 'حذف «{name}»؟ ما تقدر تتراجع عن هذا.',
  'app.tpl.deleted': 'تم حذف «{name}».',
  'app.tpl.draftRestored': 'تمت استعادة تغييرات المواضع غير المحفوظة لـ «{name}» من زيارتك الأخيرة. احفظها، أو استخدم إرجاع للقالب.',
  'app.tpl.editedByAdmin': 'عدّله المسؤول',
  'app.tpl.gone': 'هذا القالب ما عاد موجود.',
  'app.tpl.goneRefreshed': 'هذا القالب ما عاد موجود. تم تحديث القائمة.',
  'app.tpl.gotIt': 'فهمت',
  // {time} is a short duration such as "5 min" or "3 h"
  'app.tpl.ago': 'قبل {time}',
  'app.tpl.inUse': 'قيد الاستخدام',
  'app.tpl.justNow': 'قبل شوي',
  // button that closes the dialog and keeps the edits
  'app.tpl.keepEditing': 'كمّل التعديل',
  'app.tpl.keptUntil': 'النسخة القديمة محفوظة لين {date}',
  'app.tpl.limit': 'عندك {max} قالب، وهذا الحد الأقصى. احذف قالب ما تستخدمه أول.',
  'app.tpl.loadedLatest': 'تم تحميل آخر نسخة من «{name}».',
  'app.tpl.nameLabel': 'اسم القالب',
  'app.tpl.nameLength': 'أدخل اسم من 1 إلى {max} حرف.',
  'app.tpl.nameTaken': 'عندك قالب بنفس الاسم. اختر اسم ثاني.',
  'app.tpl.newIntro': 'سوّ طباعة تجريبية على ورقة عادية قبل ما تستخدمه على شيك حقيقي.',
  'app.tpl.newTitle': 'قالب جديد من التصميم القياسي',
  'app.tpl.notSaved': 'تعديلاتك ما انحفظت.',
  'app.tpl.notSavedList': 'تعديلاتك ({changes}) ما انحفظت.',
  'app.tpl.nothingToRevert': 'النسخة القديمة ما عادت محفوظة، فما في شي تتراجع عنه.',
  // {date} as "7 Dec"
  'app.tpl.onDay': 'بتاريخ {date}',
  'app.tpl.otherDevice': '«{name}» انحفظ على جهاز ثاني {when}.',
  'app.tpl.photoAccount': 'صورة في حسابك',
  'app.tpl.photoDevice': 'صورة على هذا الجهاز',
  'app.tpl.printTest': 'اطبع صفحة تجريبية',
  // text in quotation marks
  'app.tpl.quoted': '«{text}»',
  'app.tpl.recently': 'مؤخراً',
  'app.tpl.reloadTheirs': 'إعادة تحميل نسخته',
  'app.tpl.rename': 'إعادة تسمية',
  'app.tpl.renameTitle': 'إعادة تسمية القالب',
  'app.tpl.renamed': 'تمت إعادة التسمية إلى «{name}».',
  'app.tpl.revert': 'التراجع عن تغيير المسؤول',
  'app.tpl.revertConflict': 'هذا القالب انحفظ في تبويب أو نافذة ثانية. أعد تحميل الصفحة عشان تشوف هذي النسخة، وبعدين تراجع مرة ثانية إذا لا تزال تبي.',
  'app.tpl.revertText': 'بينشال تغيير المسؤول وترجع النسخة اللي قبله.',
  'app.tpl.revertTitle': 'ترجع لنسختك من «{name}»؟',
  'app.tpl.reverted': 'رجعت نسختك من «{name}».',
  'app.tpl.saveCopy': 'حفظ نسخة',
  'app.tpl.saveCopyButton': 'حفظ كنسخة…',
  'app.tpl.saveCopyIntro': 'المواضع الحالية بتنحفظ كقالب جديد. و«{name}» يبقى مثل ما هو.',
  'app.tpl.saveCopyTitle': 'حفظ كنسخة',
  'app.tpl.saveMineCopy': 'احفظ تعديلاتي كنسخة منفصلة',
  'app.tpl.saveNewButton': 'حفظ كقالب جديد…',
  'app.tpl.saveNewIntro': 'المواضع الحالية بتنحفظ كقالب جديد.',
  'app.tpl.saveNewTitle': 'حفظ كقالب جديد',
  'app.tpl.saveOffline': 'حفظ (بدون اتصال)',
  'app.tpl.saveTo': 'حفظ في «{name}»',
  'app.tpl.saved': 'تم حفظ «{name}».',
  // {when} as "2 min ago"
  'app.tpl.savedAgo': 'انحفظ {when}',
  'app.tpl.savedAs': 'انحفظ باسم «{name}». وهو الحين القالب المستخدم.',
  'app.tpl.savedOn': 'انحفظ {date}',
  'app.tpl.standardNote': 'الطباعة تستخدم التصميم القياسي لين تتحمّل القوالب. سوّ طباعة تجريبية على ورقة عادية أول.',
  'app.tpl.stillHere': 'ما انحفظ. تعديلاتك لا تزال موجودة ومحفوظة على هذا الجهاز.',
  'app.tpl.unsaved': 'تعديلات غير محفوظة – محفوظة على هذا الجهاز لين تحفظ',
  'app.tpl.use': 'استخدام',
  'app.tpl.yours': 'قوالبك',

  // --- Admin support mode ---
  // heading over the permissions, {name} is the user's first name
  'admin.support.allows': '{name} يسمح بـ',
  // screen reader name, {field} is the row label
  'admin.support.aria.pt': '{field}، حجم النص بالنقاط، فاضي = تلقائي',
  // screen reader name, {field} is the row label
  'admin.support.aria.x': '{field}، أفقي X بالمليمتر',
  // screen reader name, {field} is the row label
  'admin.support.aria.y': '{field}، عمودي Y بالمليمتر',
  'admin.support.backToUsers': 'الرجوع للمستخدمين',
  // {email} is the user's address
  'admin.support.banner': 'وضع الدعم: تعديل قوالب {email} – كل إجراء ينسجّل والمستخدم يوصله إشعار',
  // {changes} lists the edits
  'admin.support.changed': 'التغييرات: {changes}',
  'admin.support.colPt': 'الحجم (نقطة)',
  'admin.support.colText': 'النص',
  'admin.support.colX': 'أفقي X (مم)',
  'admin.support.colXShort': 'X مم',
  'admin.support.colY': 'عمودي Y (مم)',
  'admin.support.colYShort': 'Y مم',
  'admin.support.confirmOverwrite': 'أفهم إن نسخته الحالية بتنستبدل',
  'admin.support.discard': 'تجاهل التغييرات',
  'admin.support.discardText': 'تغييراتك على «{name}» ما انحفظت.',
  'admin.support.discardTitle': 'تتجاهل تغييراتك؟',
  'admin.support.emptyText': 'ما في قوالب مستخدم مفتوحة. افتحها من المستخدمين عن طريق «فتح القوالب».',
  'admin.support.exit': 'الخروج من وضع الدعم',
  'admin.support.howToSave': 'طريقة الحفظ',
  // {name} is the user's name or email
  'admin.support.listTitle': 'قوالب {name}',
  'admin.support.modeNew': 'حفظ كنسخة جديدة (يُنصح به)',
  'admin.support.modeOver': 'استبدال هذا القالب',
  'admin.support.newHint': 'ينشئ «{name}». والقالب الأصلي ما يتغيّر.',
  'admin.support.noChanges': 'ما في تغييرات بعد.',
  'admin.support.noPhoto': 'ما في صورة محفوظة في الحساب لهذا القالب. نعرض صورة الشيك القياسية مع نص تجريبي بس.',
  'admin.support.noTemplates': 'هذا المستخدم ما عنده قوالب بعد.',
  'admin.support.noteLabel': 'ملاحظة للمستخدم (تظهر على الشارة وفي الإيميل)',
  'admin.support.nudgeX': 'حرّك كل النص يمين (مم، السالب = يسار)',
  'admin.support.nudgeY': 'حرّك كل النص تحت (مم، السالب = فوق)',
  'admin.support.off': 'متوقف',
  'admin.support.on': 'شغّال',
  'admin.support.openAgain': 'فتح قوالبه',
  'admin.support.overHint': 'النسخة القديمة تنحفظ 30 يوم؛ ويقدر يتراجع.',
  'admin.support.overwrite': 'استبدال القالب',
  'admin.support.overwritten': 'تم استبدال القالب: {name}. المستخدم يوصله إيميل عن أول تغيير في جلسة الدعم هذي.',
  'admin.support.ownPhoto': 'نعرض صورة الشيك الخاصة بالمستخدم مع نص تجريبي. ما تنطبع أبداً.',
  'admin.support.permEdit': 'تعديل المواضع/الأحجام',
  'admin.support.permPhoto': 'عرض/استبدال الصورة',
  'admin.support.permsLabel': 'اللي يسمح فيه المستخدم',
  'admin.support.photoNotAllowed': 'المستخدم ما سمح بالوصول للصورة. نعرض صورة الشيك القياسية مع نص تجريبي بس.',
  'admin.support.photoReplaced': 'تم استبدال الصورة. المستخدم بيشوف هذا في قائمة النشاط.',
  'admin.support.photoShrink': 'تتصغّر إلى JPEG بحد أقصى 400 KB في هذا المتصفح قبل الإرسال.',
  'admin.support.posHelp': 'بالمليمتر من الحافة اليسرى / العلوية للشيك إلى بداية النص وخط الأساس. خلّ الحجم فاضي عشان يكون تلقائي.',
  'admin.support.posTitle': 'مواضع النص – «{name}»',
  'admin.support.previewLabel': 'معاينة القالب على صورة الشيك مع نص تجريبي',
  'admin.support.ptRange': 'حجم النص لازم يكون بين {min} و{max} نقطة، أو فاضي عشان يكون تلقائي.',
  'admin.support.readOnly': '{name} ما يسمح للمسؤول يعدّل المواضع والأحجام، فهذا العرض للقراءة فقط.',
  'admin.support.reload': 'إعادة تحميل القالب',
  'admin.support.replacePhoto': 'استبدال الصورة',
  'admin.support.replacePhotoPick': 'استبدال الصورة…',
  'admin.support.replaceText': 'الصورة المحفوظة في حسابه لـ «{name}» بتنستبدل. ما تقدر تتراجع عن هذا. وبيوصله إشعار.',
  'admin.support.replaceTitle': 'تستبدل صورة الشيك الخاصة به؟',
  'admin.support.sameShort': '= السطر 1',
  'admin.support.saveNew': 'حفظ كنسخة جديدة',
  'admin.support.saveTitle': 'حفظ في حساب {name}',
  'admin.support.savedNew': 'انحفظ كنسخة جديدة: {name}. المستخدم يوصله إيميل عن أول تغيير في جلسة الدعم هذي.',
  'admin.support.savingOff': 'الحفظ متوقف',
  'admin.support.sending': 'جاري تصغير الصورة وإرسالها…',
  'admin.support.stillOn': 'وضع الدعم لا يزال شغال',
  'admin.support.stillOnText': 'كنت تساعد {email}. افتح قوالبه مرة ثانية أو اطلع من وضع الدعم.',
  'admin.support.title': 'وضع الدعم',
  'admin.support.turnOn': 'يقدر يشغّل هذا من ملفه الشخصي.',

  // --- Admin profile ---
  'admin.profile.addPhoneTitle': 'أضف التلفون الجديد',
  'admin.profile.authTitle': 'تطبيق المصادقة',
  'admin.profile.changePassword': 'تغيير كلمة المرور',
  'admin.profile.codesLabel': 'رموز الاسترداد:',
  // {n} codes left of {total}
  'admin.profile.codesLeft': 'باقي {n} من {total}',
  'admin.profile.codesNotSaved': 'انسكّرت رموز الاسترداد الجديدة قبل ما تنحفظ. سوّ رموز جديدة مرة ثانية واحفظها في مكان آمن؛ القديمة ما عادت تشتغل.',
  'admin.profile.codesNote': 'الرموز الجديدة تحل محل كل القديمة. يحتاج رمز من تطبيق المصادقة.',
  'admin.profile.codesReady': 'رموز الاسترداد الجديدة جاهزة. القديمة ما عادت تشتغل.',
  'admin.profile.confirmPhone': 'تأكيد التلفون الجديد',
  'admin.profile.confirmWithCode': 'أكّد برمز من Microsoft Authenticator',
  'admin.profile.connected': 'Microsoft Authenticator متصل',
  'admin.profile.currentPassword': 'كلمة المرور الحالية',
  'admin.profile.email': 'إيميل المسؤول',
  'admin.profile.emailHint': 'مضبوط في إعدادات Vercel؛ غيّره من هناك.',
  'admin.profile.generate': 'إنشاء رموز جديدة',
  'admin.profile.logoutAll': 'تسجيل الخروج من كل مكان',
  'admin.profile.logoutAllNote': 'يسجّل الخروج من كل الأجهزة، ومنها هذا الجهاز.',
  'admin.profile.logoutAllText': 'يسجّل الخروج من كل جلسات المسؤول، ومنها هذي الجلسة. بتحتاج كلمة المرور ورمز من تطبيق المصادقة عشان تسجّل الدخول مرة ثانية.',
  'admin.profile.logoutAllTitle': 'تسجيل الخروج من كل مكان؟',
  'admin.profile.newCodesTitle': 'رموز الاسترداد الجديدة',
  'admin.profile.newEntryCode': 'رمز من 6 أرقام من الإدخال الجديد',
  'admin.profile.newPhone': '(تلفون جديد)',
  'admin.profile.notReplaced': 'ما تم استبدال تطبيق المصادقة.',
  'admin.profile.nothingChanged': 'ما تغيّر شي. تطبيق المصادقة الحالي لا يزال يشتغل.',
  'admin.profile.oneCodeUsed': 'تم استخدام رمز استرداد واحد.',
  'admin.profile.passwordChanged': 'تم تغيير كلمة المرور. وتم تسجيل الخروج من جلسات المسؤول الثانية.',
  'admin.profile.qrLabel': 'رمز QR لإضافة fillmycheque admin إلى Microsoft Authenticator على التلفون الجديد',
  'admin.profile.recoveryCode': 'رمز الاسترداد',
  'admin.profile.regenText': 'الرموز الجديدة تحل محل كل القديمة، والرموز القديمة توقف على طول. أدخل الرمز الحالي من Microsoft Authenticator عشان تكمّل.',
  'admin.profile.regenTitle': 'إنشاء رموز استرداد جديدة',
  'admin.profile.replaceButton': 'استبدال…',
  'admin.profile.replaceNote': 'يحتاج رمز تطبيق المصادقة الحالي أو رمز استرداد.',
  'admin.profile.replaceText': 'استخدم هذا لما تنتقل لتلفون جديد. أول أكّد إنه إنت بالرمز الحالي من Microsoft Authenticator، أو برمز استرداد واحد إذا التلفون القديم مب موجود.',
  'admin.profile.replaceTitle': 'استبدال تطبيق المصادقة',
  'admin.profile.replaced': 'تطبيق المصادقة الجديد متصل. وتم تسجيل الخروج من جلسات المسؤول الثانية. احذف إدخال “fillmycheque · admin” القديم من التلفون القديم.',
  // screen reader only, after the code count
  'admin.profile.runningLow': '(قاربت تخلص)',
  'admin.profile.samePassword': 'اختر كلمة مرور جديدة مختلفة عن الحالية.',
  // {app} is the app name in bold
  'admin.profile.scan1': 'افتح {app} على التلفون الجديد',
  'admin.profile.scanLead': 'وبعدين أدخل الرمز المكوّن من 6 أرقام اللي يظهر في الإدخال الجديد.',
  // {date} is a short date
  'admin.profile.setUp': 'تم الإعداد {date}',
  'admin.profile.signins': 'آخر عمليات تسجيل الدخول',
  'admin.profile.timedOut': 'انتهى وقت هذي الخطوة. ابدأ الاستبدال من جديد؛ تطبيق المصادقة الحالي لا يزال يشتغل.',
  'admin.profile.title': 'الملف الشخصي',
  'admin.profile.useCode': 'استخدم رمز تطبيق المصادقة بداله',
  'admin.profile.useRecovery': 'التلفون القديم مب موجود؟ استخدم رمز استرداد بداله',
  'admin.profile.usesUp': 'يستهلك رمز الاسترداد هذا.',

  // --- Admin analytics ---
  'admin.an.allActive': 'كل المستخدمين النشطين سجّلوا الدخول خلال آخر {days} يوم.',
  'admin.an.c.active': 'المستخدمين النشطين',
  'admin.an.c.activeSum': 'المستخدمين اللي سجّلوا الدخول أو استخدموا التطبيق: {today} اليوم، و{last7} في آخر 7 أيام، و{last30} في آخر 30 يوم.',
  'admin.an.c.emails': 'الإيميلات المرسلة',
  'admin.an.c.emailsNote': 'الحد يومي ({limit})؛ اختر الأيام عشان تقارن كل يوم فيه.',
  'admin.an.c.emailsSum': '{count} إيميل أرسلها التطبيق في هذي الفترة.',
  'admin.an.c.emailsSumPeak': '{count} إيميل أرسلها التطبيق في هذي الفترة، أكثرها يوم {day} ({peak}).',
  'admin.an.c.funnel': 'طلبات الوصول والحسابات',
  'admin.an.c.funnelSum': '{requests} طلب وصول، {approved} موافقة، {invited} دعوة، {rejected} رفض، {removed} حساب محذوف في هذي الفترة.',
  'admin.an.c.hist': 'القوالب لكل مستخدم',
  'admin.an.c.histSum': 'كم مستخدم نشط عنده كم قالب.',
  'admin.an.c.newUsers': 'المستخدمين الجدد مع الوقت',
  'admin.an.c.newUsersSum': '{accounts} حساب جديد (بموافقة أو دعوة) و{requests} طلب في هذي الفترة.',
  'admin.an.c.pace': 'عمليات الكتابة في التخزين هذا الشهر',
  'admin.an.c.paceHint': 'أشّر على يوم، أو ركّز على الرسم واستخدم الأسهم، عشان تقرأ قيمه.',
  'admin.an.c.paceSum': 'عمليات الكتابة لين الحين {count} وبالمعدل الحالي بتوصل {projected} آخر الشهر، والحد المجاني {limit}.',
  'admin.an.c.prints': 'الطباعة مع الوقت',
  'admin.an.c.printsNote': 'طباعاتك أنت (من شيكاتي) تنحسب بعيد عن المستخدمين وتظهر كجزء منفصل.',
  'admin.an.c.printsSum': '{count} طباعة من المستخدمين في {range}، منها {pct} طباعة تجريبية.',
  'admin.an.c.printsSumMine': '{count} طباعة من المستخدمين في {range}، منها {pct} طباعة تجريبية؛ وطباعاتك أنت تظهر منفصلة.',
  'admin.an.c.reads': 'عمليات القراءة من التخزين شهرياً',
  'admin.an.c.readsSum': '{count} عملية قراءة هذا الشهر لين الحين من {limit} مجانية كل شهر.',
  'admin.an.c.signins': 'عمليات تسجيل الدخول',
  'admin.an.c.signinsNote': 'الفاشلة تشمل كلمات المرور والرموز الغلط، ومنها محاولات لإيميلات غير معروفة.',
  'admin.an.c.signinsSum': '{ok} تسجيل دخول ناجح و{failed} محاولة فاشلة ({pct})، مع {locks} إيقاف أو قفل.',
  'admin.an.c.writes': 'عمليات الكتابة في التخزين شهرياً',
  'admin.an.c.writesSum': '{count} عملية كتابة هذا الشهر لين الحين من {limit} مجانية كل شهر؛ حفظ القوالب يتوقف عند {pause}.',
  'admin.an.col.email': 'البريد الإلكتروني',
  'admin.an.col.lastPrint': 'آخر طباعة',
  'admin.an.col.lastSignin': 'آخر تسجيل دخول',
  'admin.an.col.name': 'الاسم',
  'admin.an.col.real': 'فعلية',
  'admin.an.col.share': 'نسبة التجريبية',
  'admin.an.col.templates': 'القوالب',
  'admin.an.col.test': 'تجريبية',
  'admin.an.col.users': 'المستخدمين',
  'admin.an.day': 'اليوم',
  'admin.an.daysAgo#zero': 'قبل {count} يوم',
  'admin.an.daysAgo#one': 'قبل يوم',
  'admin.an.daysAgo#two': 'قبل يومين',
  'admin.an.daysAgo#few': 'قبل {count} أيام',
  'admin.an.daysAgo#many': 'قبل {count} يوم',
  'admin.an.daysAgo#other': 'قبل {count} يوم',
  'admin.an.hist.more': '{count} قوالب أو أكثر',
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
  'admin.an.i.emailsPeakPerDay': 'أعلى عدد إيميلات كان {count} يوم {day} (الحد {limit} يومياً).',
  'admin.an.i.failed': '{pct}% من محاولات تسجيل الدخول فشلت.',
  'admin.an.i.failedLocks': '{pct}% من محاولات تسجيل الدخول فشلت ({locks} إيقاف أو قفل).',
  'admin.an.i.idle#zero': 'ما في مستخدمين ما سجّلوا الدخول من {days} يوم أو أكثر.',
  'admin.an.i.idle#one': 'مستخدم واحد ما سجّل الدخول من {days} يوم أو أكثر.',
  'admin.an.i.idle#two': 'مستخدمين اثنين ما سجّلوا الدخول من {days} يوم أو أكثر.',
  'admin.an.i.idle#few': '{count} مستخدمين ما سجّلوا الدخول من {days} يوم أو أكثر.',
  'admin.an.i.idle#many': '{count} مستخدم ما سجّلوا الدخول من {days} يوم أو أكثر.',
  'admin.an.i.idle#other': '{count} مستخدم ما سجّلوا الدخول من {days} يوم أو أكثر.',
  'admin.an.i.neverSignedIn#zero': 'ما في مستخدمين موافَق عليهم ما سجّلوا الدخول أبداً.',
  'admin.an.i.neverSignedIn#one': 'مستخدم واحد موافَق عليه ما سجّل الدخول أبداً.',
  'admin.an.i.neverSignedIn#two': 'مستخدمين اثنين موافَق عليهم ما سجّلوا الدخول أبداً.',
  'admin.an.i.neverSignedIn#few': '{count} مستخدمين موافَق عليهم ما سجّلوا الدخول أبداً.',
  'admin.an.i.neverSignedIn#many': '{count} مستخدم موافَق عليهم ما سجّلوا الدخول أبداً.',
  'admin.an.i.neverSignedIn#other': '{count} مستخدم موافَق عليهم ما سجّلوا الدخول أبداً.',
  'admin.an.i.noPrints': 'ما انحسبت أي طباعة في هذي الفترة.',
  'admin.an.i.noTemplate#zero': 'ما في مستخدمين نشطين بدون قالب.',
  'admin.an.i.noTemplate#one': 'مستخدم نشط واحد ما عنده قالب بعد.',
  'admin.an.i.noTemplate#two': 'مستخدمين نشطين اثنين ما عندهم قالب بعد.',
  'admin.an.i.noTemplate#few': '{count} مستخدمين نشطين ما عندهم قالب بعد.',
  'admin.an.i.noTemplate#many': '{count} مستخدم نشط ما عندهم قالب بعد.',
  'admin.an.i.noTemplate#other': '{count} مستخدم نشط ما عندهم قالب بعد.',
  'admin.an.i.oneUser': 'مستخدم واحد سوّى {pct}% من الطباعة في الأشهر المعروضة ({name}).',
  'admin.an.i.pending#zero': 'ما في طلبات وصول تنتظر قرار.',
  'admin.an.i.pending#one': 'طلب وصول واحد ينتظر قرار.',
  'admin.an.i.pending#two': 'طلبين للوصول ينتظرون قرار.',
  'admin.an.i.pending#few': '{count} طلبات وصول تنتظر قرار.',
  'admin.an.i.pending#many': '{count} طلب وصول ينتظر قرار.',
  'admin.an.i.pending#other': '{count} طلب وصول ينتظر قرار.',
  'admin.an.i.printsDown': 'الطباعة نزلت {pct}% مقارنةً مع {period} ({count} الحين).',
  'admin.an.i.printsStarted': 'بدأت الطباعة: {count} في هذي الفترة، وما كان في ولا وحدة في {period}.',
  'admin.an.i.printsUp': 'الطباعة زادت {pct}% مقارنةً مع {period} ({count} الحين).',
  'admin.an.i.reads': 'عمليات القراءة من التخزين بالمعدل الحالي بتوصل {count} من {limit} هذا الشهر.',
  'admin.an.i.testShare': 'الطباعة التجريبية {pct}% من كل الطباعة.',
  'admin.an.i.testShareHigh': 'الطباعة التجريبية {pct}% من كل الطباعة؛ يمكن المستخدمين يحتاجون مساعدة في ضبط المواضع.',
  'admin.an.i.writes': 'عمليات الكتابة في التخزين بالمعدل الحالي بتوصل {count} من {limit} هذا الشهر ({pct}%).',
  'admin.an.i.writesPause': 'عمليات الكتابة في التخزين بالمعدل الحالي بتوصل {count} من {limit} هذا الشهر؛ حفظ القوالب يتوقف عند {pause}% ({pct}%).',
  'admin.an.inactiveTitle': 'المستخدمين غير النشطين',
  'admin.an.includeMine': 'ضمّن طباعاتي',
  'admin.an.insights': 'ملاحظات',
  'admin.an.lead': 'كيف تنستخدم الخدمة: الطباعة، والمستخدمين، وتسجيل الدخول، والإيميلات، والتخزين. أعداد بس؛ ما ينحفظ أبداً أي شي مكتوب على الشيك. الطباعة تنحسب لما تكتمل نافذة الطباعة اللي انفتحت من طباعة أو طباعة تجريبية (المتصفح ما يقدر يفرّق بين صفحة انطبعت ونافذة انلغت).',
  'admin.an.loading': 'جاري تحميل الإحصائيات…',
  'admin.an.manage': 'إدارة الحسابات من المستخدمين',
  // month and year, e.g. "Dec 2026"
  'admin.an.month': '{month} {year}',
  'admin.an.monthHead': 'الشهر',
  'admin.an.neverSignedIn': 'ما سجّل الدخول أبداً',
  'admin.an.noChange': 'بدون تغيير',
  'admin.an.noTop': 'ما انحسبت طباعة للمستخدمين الحاليين في الأشهر المعروضة.',
  'admin.an.nothing': 'ما في شي لافت للنظر بعد.',
  // a percentage
  'admin.an.pct': '{n}%',
  'admin.an.period': 'الفترة',
  // the period compared with
  'admin.an.prev.days': 'الـ 30 يوم اللي قبلها',
  'admin.an.prev.weeks': 'الـ 12 أسبوع اللي قبلها',
  'admin.an.range.all': 'كامل المدة',
  'admin.an.range.days': 'آخر 30 يوم',
  'admin.an.range.months': 'آخر 12 شهر',
  'admin.an.range.weeks': 'آخر 12 أسبوع',
  'admin.an.rangeIn.all': 'كامل المدة',
  // inside a sentence: "12 prints by users in the last 30 days"
  'admin.an.rangeIn.days': 'آخر 30 يوم',
  'admin.an.rangeIn.months': 'آخر 12 شهر',
  'admin.an.rangeIn.weeks': 'آخر 12 أسبوع',
  'admin.an.refresh': 'تحديث',
  'admin.an.s.active': 'المستخدمين النشطين',
  'admin.an.s.activeMonth': 'المستخدمين النشطين في الشهر',
  'admin.an.s.activeWeek': 'المستخدمين النشطين (أكثر يوم)',
  'admin.an.s.approved': 'موافَق عليهم',
  'admin.an.s.dailyLimit': 'الحد اليومي',
  'admin.an.s.deleted': 'حذفها أصحابها',
  'admin.an.s.failed': 'فاشلة',
  'admin.an.s.freeLimit': 'الحد المجاني',
  'admin.an.s.invited': 'مدعوّين',
  'admin.an.s.locked': 'إيقاف أو قفل',
  'admin.an.s.myPrints': 'طباعاتي',
  'admin.an.s.newAccounts': 'حسابات جديدة',
  'admin.an.s.onPace': 'المتوقع',
  'admin.an.s.pausesAt': 'الحفظ يتوقف عند',
  'admin.an.s.reads': 'القراءة',
  'admin.an.s.realPrints': 'طباعة فعلية',
  'admin.an.s.rejected': 'مرفوضة',
  'admin.an.s.removed': 'حذفتها أنت',
  'admin.an.s.requests': 'طلبات الوصول',
  'admin.an.s.reserve': 'محجوز لرموز تسجيل الدخول من',
  'admin.an.s.successful': 'ناجحة',
  'admin.an.s.testPrints': 'طباعة تجريبية',
  'admin.an.s.writes': 'الكتابة',
  'admin.an.s.writesSoFar': 'الكتابة لين الحين',
  'admin.an.seg.all': 'الكل',
  'admin.an.seg.days': 'أيام',
  'admin.an.seg.months': 'أشهر',
  'admin.an.seg.weeks': 'أسابيع',
  'admin.an.since': 'البيانات من {month} · {range} · تقريبية · آخر تحديث {time}. الأيام حسب توقيت UTC.',
  'admin.an.tile.activeSub': '{count} في آخر 30 يوم',
  'admin.an.tile.activeToday': 'المستخدمين النشطين اليوم',
  'admin.an.tile.emails': 'إيميلات اليوم',
  'admin.an.tile.emailsSub': 'الحد اليومي لحساب الإيميل؛ آخر {count} محجوزة لرموز تسجيل الدخول',
  'admin.an.tile.inactive': 'المستخدمين غير النشطين',
  'admin.an.tile.inactiveSub': 'بدون تسجيل دخول من {days}+ يوم، أو أبداً',
  'admin.an.tile.newUsers': 'المستخدمين الجدد',
  'admin.an.tile.newUsersSub': '{approved} موافقة · {invited} دعوة',
  'admin.an.tile.pace': 'المتوقع {count} (تقريباً)',
  'admin.an.tile.prints': 'الطباعة',
  'admin.an.tile.printsSub': '{real} فعلية · {test} تجريبية',
  'admin.an.tile.reads': 'عمليات القراءة من التخزين هذا الشهر',
  'admin.an.tile.waiting': 'الطلبات بالانتظار',
  'admin.an.tile.waitingSub': '{count} حساب نشط',
  'admin.an.tile.writes': 'عمليات الكتابة في التخزين هذا الشهر',
  'admin.an.title': 'الإحصائيات',
  'admin.an.topRemoved': 'الحسابات المحذوفة: {real} طباعة فعلية و{test} تجريبية، محسوبة في المجموع بدون أسماء.',
  // {month} as "Dec 2026"
  'admin.an.topSince': 'من {month}.',
  'admin.an.topTitle': 'أكثر المستخدمين طباعةً',
  'admin.an.unknown': 'غير معروف',
  'admin.an.upFromZero': 'زيادة من 0',
  // a change and the period compared with, e.g. "+25% vs the 30 days before"
  'admin.an.vs': '{change} مقارنةً مع {period}',
  'admin.an.week': 'الأسبوع',
  // week commencing, e.g. "w/c 30 Nov"
  'admin.an.weekOf': 'أسبوع {day}',

  // --- Admin charts ---
  'admin.chart.count': 'العدد',
  'admin.chart.empty': 'ما انحسب شي في هذي الفترة بعد.',
  'admin.chart.hint': 'أشّر على عمود، أو ركّز على الرسم واستخدم الأسهم، عشان تقرأ قيمه.',
  'admin.chart.legend': 'مفتاح الرسم',
  'admin.chart.period': 'الفترة',
  // screen reader name of a chart, {title} is its title
  'admin.chart.plotLabel': '{title}. الأسهم تقرأ القيم؛ والجدول اللي تحت فيه كل الأرقام.',
  // what a screen reader calls the chart element
  'admin.chart.role': 'رسم بياني',
  'admin.chart.showTable': 'عرض كجدول',
  'admin.chart.step': 'الخطوة',
  'admin.chart.total': 'المجموع {n}',

  // --- Main app: banners ---
  'app.banner.offline': 'إنت غير متصل. الطباعة تشتغل بالقالب المفتوح، والحفظ ينتظر لين يرجع الاتصال.',
  'app.banner.offlineNoTemplate': 'إنت غير متصل. ما نقدر نحمّل قوالبك الحين، فالطباعة تستخدم التصميم القياسي. سوّ طباعة تجريبية على ورقة عادية أول.',
  'app.banner.signInAgain': 'سجّل الدخول مرة ثانية',

  // --- Main app: printing ---
  'app.main.applyWords': 'اضغط ✓ في خانة المبلغ كتابةً عشان تعتمد تعديلك أول (أو شيل العلامة عن تعديل المبلغ كتابةً).',
  'app.main.backToPrinting': 'الرجوع للطباعة',
  'app.main.badAmount': 'أدخل مبلغ صحيح، مثلاً 1500 أو 1500.50',
  // {fields} lists what is missing
  'app.main.fillIn': 'عبّ {fields} أول لو سمحت (أو شيل العلامة عنه).',
  // between the missing items
  'app.main.listSep': '، ',
  'app.main.logoutOffline': 'إنت غير متصل، فما قدرنا نسجّل خروجك من الخادم. تم مسح بيانات الشيك من هذا الجهاز. سجّل الخروج مرة ثانية لما يرجع الاتصال.',
  'app.main.missingAmount': 'مبلغ صحيح',
  'app.main.missingDate': 'التاريخ',
  'app.main.missingPayee': 'اسم المستفيد',
  'app.main.nothingTicked': 'ما في شي محدد للطباعة. حط علامة على واحد على الأقل: التاريخ أو اسم المستفيد أو المبلغ.',
  'app.main.profileFailed': 'ما قدرنا نفتح الملف الشخصي والإعدادات الحين. أعد تحميل الصفحة وحاول مرة ثانية.',
  // {words} and {figures} are the amount as it prints
  'app.main.words': 'كتابةً: {words} ·  بالأرقام: {figures}',
  'app.main.wordsEdited': 'كتابةً (معدّل): {words} ·  بالأرقام: {figures}',
  'app.main.wordsEmpty': 'المبلغ كتابةً بيظهر هنا.',

  // --- Main app: profile ---
  'app.act.aTemplate': 'قالب',
  // {name} is the quoted template name
  'app.act.added': 'أضاف القالب {name}',
  'app.act.changed': 'عدّل {name}',
  // {changes} lists the position changes
  'app.act.changedWith': 'عدّل {name} ({changes})',
  'app.act.empty': 'ما في شي بعد. لما المسؤول يفتح قوالبك أو يعدّلها، بيظهر هنا.',
  'app.act.ended': 'خلّص مساعدتك في قوالبك',
  // unread badge, {n} items
  'app.act.new': '{n} جديد',
  'app.act.newBadge': 'جديد',
  // {note} is the admin's note
  'app.act.note': 'ملاحظة: «{note}»',
  'app.act.other': 'إجراء من المسؤول على حسابك',
  'app.act.replacedPhoto': 'استبدل صورة الشيك لـ {name}',
  'app.act.revert': 'تراجع',
  'app.act.revertLabel': 'التراجع عن تغيير المسؤول على {name}',
  'app.act.reverted': 'تراجعت عن تغيير المسؤول على {name}',
  'app.act.started': 'فتح قوالبك عشان يساعدك',
  'app.act.title': 'نشاط المسؤول على حسابي',
  'app.act.viewedPhoto': 'عرض صورة الشيك لـ {name}',
  'app.act.viewedTemplate': 'عرض القالب {name}',
  'app.del.button': 'حذف حسابي وكل البيانات…',
  'app.del.buttonShort': 'حذف حسابي…',
  'app.del.checkFields': 'اكتب {word} وكلمة المرور، وبعدين حاول مرة ثانية.',
  'app.del.note': 'يحذف القوالب والصور المحفوظة وبيانات الدخول. ما تقدر تتراجع عنه.',
  'app.del.passwordNote': 'أدخل كلمة المرور الحالية عشان تأكد إنه إنت.',
  'app.del.region': 'حذف الحساب',
  'app.del.submit': 'حذف كل شي',
  'app.del.text': 'هذا يحذف قوالبك، والصور المحفوظة في حسابك، وبيانات الدخول. وصورك ومسوداتك على هذا الجهاز تنمسح بعد؛ والحسابات الثانية على هذا المتصفح تبقى بياناتها.',
  'app.del.title': 'تحذف حسابك وكل البيانات؟',
  // {word} is DELETE in bold
  'app.del.typeWord': 'اكتب {word} للتأكيد',
  // {word} is DELETE, which is typed as it is
  'app.del.wrongPassword': 'كلمة المرور غير صحيحة، فما انحذف شي. المحاولات الخاطئة الكثيرة توقف حسابك لمدة 15 دقيقة.',
  'app.perm.edit': 'المسؤول يقدر يعدّل مواضعي/أحجامي',
  'app.perm.editText': 'يخلّي المالك يصلّح قالب مب مضبوط. كل تغيير عليه علامة، وينرسل لك بالإيميل، وتقدر تتراجع عنه.',
  'app.perm.photo': 'المسؤول يقدر يشوف/يستبدل صورة شيكي',
  'app.perm.photoText': 'صورتك فيها بيانات حسابك. لو هذا الخيار متوقف، المسؤول يستخدم صورة الشيك القياسية.',
  'app.perm.title': 'اللي يقدر المسؤول يسويه بحسابي',
  'app.profile.activityRow': 'نشاط المسؤول',
  'app.profile.email': 'البريد الإلكتروني (للدخول)',
  'app.profile.emailHint': 'عشان تغيّر إيميلك، تواصل مع المسؤول.',
  'app.profile.emailHintShort': 'عشان تغيّره، تواصل مع المسؤول.',
  'app.profile.emailShort': 'البريد الإلكتروني',
  'app.profile.langHint': 'تنستخدم لهذي الصفحات وللإيميلات اللي نرسلها لك.',
  'app.profile.logoutAllText': 'يسجّل الخروج من كل الأجهزة، ومنها هذا الجهاز. بتحتاج كلمة المرور ورمز يوصلك على الإيميل عشان تسجّل الدخول مرة ثانية.',
  'app.profile.more': 'إعدادات أكثر',
  'app.profile.title': 'الملف الشخصي والإعدادات',
  'app.pw.backToProfile': 'الرجوع للملف الشخصي',
  'app.pw.blocked': 'ما تغيّر شي. حاول مرة ثانية بعدين.',
  'app.pw.changed': 'تم تغيير كلمة المرور. وتم تسجيل الخروج من أجهزتك الثانية وأرسلنا لك تأكيد على الإيميل.',
  'app.pw.checkPasswords': 'راجع كلمات المرور وحاول مرة ثانية.',
  // {email} is the masked address
  'app.pw.codeLead': 'أدخل الرمز اللي أرسلناه إلى {email} عشان تكمّل تغيير كلمة المرور.',
  'app.pw.confirmTitle': 'تغيير كلمة المرور · تأكيد',
  'app.pw.enterCurrent': 'أدخل كلمة المرور الحالية.',
  'app.pw.next': 'التالي: بنرسل لك رمز على الإيميل للتأكيد.',
  'app.pw.noMatch': 'كلمات المرور الجديدة مب متطابقة.',
  'app.pw.notChanged': 'ما تم تغيير كلمة المرور.',
  'app.pw.timedOut': 'انتهى وقت هذي الخطوة. اضغط متابعة عشان يوصلك رمز جديد.',
  'app.pw.wrongCurrent': 'كلمة المرور الحالية غير صحيحة. المحاولات الخاطئة الكثيرة توقف حسابك لمدة 15 دقيقة.',
  'app.pw.yourEmail': 'إيميلك',

  // --- Admin workspace ---
  'app.ws.back': 'الرجوع للوحة المسؤول',
  'app.ws.endSoon': 'جلسة المسؤول بتنتهي قريب (الحد 4 ساعات).',
  'app.ws.endWarn': 'جلسة المسؤول بتنتهي بعد {time} (الحد 4 ساعات). اطبع أو احفظ اللي تحتاجه الحين؛ بتحتاج تسجّل الدخول مرة ثانية.',
  // {time} as "3 h 12 min"
  'app.ws.endsIn': 'الجلسة تنتهي بعد {time}',
  'app.ws.idleSoon': 'بيتم تسجيل خروجك قريب لأنه ما في أي نشاط من فترة.',
  'app.ws.idleWarn': 'بيتم تسجيل خروجك بعد {time} لأنه ما في أي نشاط من فترة.',
  'app.ws.note': 'قوالبك الخاصة، مب حساب مستخدم.',
  'app.ws.region': 'مساحة عمل المسؤول',
  'app.ws.stay': 'خلّني مسجّل الدخول',
  'app.ws.title': 'شيكاتي (مساحة عمل المسؤول)',
  'app.ws.underMinute': 'أقل من دقيقة',
  'app.ws.wordmark': 'fillmycheque مساحة عمل المسؤول، طباعة شيك',

  // --- Page titles ---
  'title.workspace': 'شيكاتي · المسؤول · fillmycheque',

  // --- Main app: cheque photo ---
  'app.photo.addFirst': 'أضف صورة أول.',
  'app.photo.addFirstHint': 'أضف صورة أول. تبقى على هذا الجهاز إلا إذا شغّلت هذا الخيار.',
  'app.photo.chooseFirst': 'اختر قالب أو أنشئ واحد أول.',
  'app.photo.copyDeleted': 'انحذفت النسخة اللي في حسابك. الصورة تبقى على هذا الجهاز.',
  'app.photo.deviceOnly': 'محفوظة على هذا الجهاز بس',
  'app.photo.inAccount': 'محفوظة في حسابك (مشفّرة)',
  'app.photo.keepFailed': 'هذا المتصفح ما قدر يحفظ الصورة. تأكد إنه مب في وضع التصفح الخاص وحاول مرة ثانية.',
  // {state} is "saved on this device only" in bold
  'app.photo.nowDevice': 'الحين: {state}. شغّله عشان تشوفها على أجهزتك الثانية.',
  'app.photo.nowKept': 'الصورة الحين محفوظة في حسابك (مشفّرة).',
  // {state} is "kept in your account (encrypted)" in bold
  'app.photo.nowOnline': 'الحين: {state} وعلى هذا الجهاز. وقّفه عشان تبقيها على هذا الجهاز بس.',
  'app.photo.off': 'متوقف',
  'app.photo.on': 'شغّال',
  'app.photo.readError': 'ما قدرنا نقرأ هذي الصورة. استخدم JPG أو PNG؛ بيتم تصغيرها إلى 400 KB.',
  'app.photo.readFailed': 'هذا المتصفح ما قدر يقرأ الصورة. اخترها مرة ثانية.',
  'app.photo.remove': 'حذف الصورة',
  'app.photo.removeBoth': 'الصورة بتنحذف من هذا الجهاز ومن حسابك. الطباعة ما تتأثر.',
  'app.photo.removeDevice': 'الصورة بتنحذف من هذا الجهاز. الطباعة ما تتأثر.',
  'app.photo.removeFailed': 'هذا المتصفح ما قدر يحذف الصورة. حاول مرة ثانية.',
  'app.photo.removeTitle': 'تحذف الصورة؟',
  'app.photo.removed': 'انحذفت الصورة. ورجعت صورة الشيك القياسية.',
  // {kb} is the size in kilobytes
  'app.photo.savedBoth': 'انحفظت الصورة على هذا الجهاز وفي حسابك ({kb} KB).',
  'app.photo.savedDevice': 'انحفظت الصورة على هذا الجهاز ({kb} KB). هي بس دليل وما تنطبع أبداً.',
  'app.photo.shrinking': 'جاري تصغير الصورة…',

  // --- Main app: page ---
  'app.bar.empty': 'ما عندك قوالب بعد. ابدأ من تصميم الشيك القياسي، وسوّ طباعة تجريبية على ورقة عادية، وبعدين احفظه.',
  'app.bar.label': 'القالب',
  'app.bar.loading': 'جاري تحميل قوالبك…',
  'app.bar.start': 'ابدأ من التصميم القياسي',
  'app.form.amount': 'المبلغ (درهم)',
  // keep the example number in Western digits
  'app.form.amountHint': 'مثلاً 1500.50',
  'app.form.applyWords': 'اعتمد هذي الكتابة',
  'app.form.date': 'التاريخ',
  'app.form.editWords': 'تعديل المبلغ كتابةً',
  'app.form.label': 'بيانات الشيك',
  'app.form.payee': 'اسم المستفيد',
  'app.form.payeeHint': 'الاسم بالضبط مثل ما لازم يظهر',
  'app.form.printAmount': 'طباعة المبلغ',
  'app.form.printDate': 'طباعة التاريخ',
  'app.form.printPayee': 'طباعة اسم المستفيد',
  'app.form.privacy': 'التاريخ والمستفيد والمبلغ تبقى على هذا الجهاز. ما تنرسل أبداً للخادم، حتى لما تحفظ قالب.',
  'app.form.privacyShort': 'ما تنرسل أبداً للخادم.',
  'app.form.wordsLabel': 'المبلغ كتابةً مثل ما لازم ينطبع',
  'app.how.alone': 'لحاله',
  // {lead} is "Before using a real cheque:" in bold, {test} is the button name "Test print"
  'app.how.before': '{lead} قص ورقة عادية بمقاس الشيك (195 × 95 مم)، وحطها بنفس الطريقة واضغط {test}. حطها فوق شيك مقابل الضو. إذا النص مب في مكانه، حرّكه من مواضع النص أو استخدم «الطباعة تطلع مزاحة؟» وجرّب مرة ثانية.',
  'app.how.beforeLead': 'قبل ما تستخدم شيك حقيقي:',
  'app.how.colour': 'أبيض وأسود',
  'app.how.headers': 'متوقفة',
  'app.how.layout': 'عمودي',
  'app.how.margins': 'بلا',
  'app.how.scale': '100% / افتراضي',
  // {alone} is the word "alone" in bold
  'app.how.step1': 'حط الشيك {alone} في مدخل الورق في الطابعة (المدخل الخلفي أو اليدوي إذا موجود)، بنفس اتجاه الطباعة التجريبية، ودليل الورق ملاصق له.',
  // {print} is the button name "Print cheque"
  'app.how.step2': 'عبّ التاريخ والمستفيد والمبلغ، وبعدين اضغط {print}.',
  // placeholders are the print settings in bold; {paper} is A4
  'app.how.step3': 'في نافذة الطباعة: اختر الطابعة، والمقياس {scale} (مب «ملاءمة للصفحة»)، والهوامش {margins}، والرأس والتذييل {headers}، و{colour}. حجم الورق {paper}، والاتجاه {layout}.',
  'app.how.step4': 'راجع الشيك المطبوع، وبعدين وقّعه بيدك. إذا في شي مب مضبوط، أتلف الشيك واستخدم شيك جديد. لا تصلّحه.',
  'app.how.title': 'طريقة الطباعة',
  'app.list.new': '+ جديد من التصميم القياسي',
  'app.menu.label': 'القائمة',
  'app.menu.logout': 'تسجيل الخروج',
  'app.menu.open': 'القائمة ▾',
  'app.menu.print': 'طباعة شيك',
  'app.menu.profile': 'الملف الشخصي والإعدادات',
  'app.menu.templates': 'قوالبي',
  'app.phoneNote': 'الطباعة من التلفون: جرّب على ورقة عادية أول.',
  'app.photo.cleaned': 'تتصغّر وتتنظّف في متصفحك (تنشال بيانات الموقع GPS والكاميرا المخفية) قبل ما تنحفظ. هي بس دليل على الشاشة وما تنطبع أبداً.',
  'app.photo.keep': 'احفظ هذي الصورة في حسابي (مشفّرة)',
  'app.photo.take': '📷 صوّر أو ارفع صورة',
  'app.photo.tip': 'نصيحة: غطِّ رقم الحساب والآيبان (IBAN) قبل الرفع. المهم بس التصميم.',
  'app.photo.title': 'صورة الشيك لهذا القالب',
  'app.photo.upload': '⬆ ارفع صورة الشيك',
  'app.pos.chips': 'اختر النص اللي تبي تحرّكه',
  'app.pos.colPt': 'حجم النص',
  'app.pos.colX': 'أفقي (X)',
  'app.pos.colY': 'عمودي (Y)',
  'app.pos.help': 'بالمليمتر من الحافة اليسرى / العلوية للشيك إلى بداية النص وخط الأساس؛ 1 سم = 10 مم. حجم النص بالنقاط: الخانة تعرض الحجم المستخدم؛ اكتب رقم عشان تثبّته، وامسح الخانة عشان يرجع تلقائي.',
  'app.pos.kept2': 'التغييرات تظهر على صورة الشيك على طول وتنحفظ على هذا الجهاز لين تحفظ. القفل يرجع لما تطبع أو تعيد التحميل.',
  'app.pos.nudgeX': 'حرّك النص يمين (مم، السالب = يسار)',
  'app.pos.nudgeY': 'حرّك النص تحت (مم، السالب = فوق)',
  'app.pos.reset': 'إرجاع للقالب',
  'app.pos.shifted': 'الطباعة تطلع مزاحة؟ اضبطها هنا',
  'app.pos.shiftedNote': '(أغلب الناس ما يحتاجون هذا)',
  'app.pos.title': 'مواضع النص',
  'app.preview': 'معاينة الشيك مع نصك عليه',
  'app.print.print': 'طباعة الشيك',
  'app.print.printLong': '2. طباعة الشيك',
  'app.print.test': 'طباعة تجريبية',
  'app.print.testLong': '1. طباعة تجريبية (ورقة عادية)',
  'app.skip': 'انتقل لنموذج الشيك',
  'app.wordmark': 'fillmycheque، طباعة شيك',

  // --- Emails (sent by the mail relay; apps-script/MailText.gs is built from these) ---
  'mail.approved.subject': 'تمت الموافقة على وصولك إلى fillmycheque',
  'mail.approved.text': 'تمت الموافقة على طلبك لاستخدام fillmycheque. أعدّ كلمة المرور عشان تبدأ:',
  'mail.codeIgnore': 'إذا ما طلبت هذا الرمز، تقدر تتجاهل هذا الإيميل؛ يمكن أحد كتب إيميلك بالغلط.',
  'mail.deleted.photos': 'صور الشيكات المحفوظة على أجهزتك بس تبقى هناك لين تمسحها من متصفحك.',
  'mail.deleted.subject': 'تم حذف حسابك في fillmycheque',
  'mail.deleted.text': 'تم حذف حسابك في fillmycheque وكل شي محفوظ فيه.',
  'mail.digest.link': 'افتح صفحة المسؤول',
  'mail.digest.subject': 'fillmycheque: طلبات وصول بالانتظار',
  // {count} requests are waiting, {newCount} of them arrived since the last summary
  'mail.digest.text#zero': 'ما في طلبات وصول بانتظار مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#one': 'طلب وصول واحد بانتظار مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#two': 'طلبين للوصول بانتظار مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#few': '{count} طلبات وصول بانتظار مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#many': '{count} طلب وصول بانتظار مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.digest.text#other': '{count} طلب وصول بانتظار مراجعتك ({newCount} جديد من آخر ملخص).',
  'mail.emailChanged.notYou': 'إذا ما كنت متوقع هذا، رد على هذا الإيميل عشان تتواصل مع المسؤول.',
  'mail.emailChanged.subject': 'تم تغيير بريدك الإلكتروني في fillmycheque',
  'mail.emailChanged.text': 'تم تغيير البريد الإلكتروني لحسابك في fillmycheque. سجّل الدخول بالعنوان الجديد من الحين ورايح.',
  'mail.expires': 'الرمز ينتهي بعد 5 دقائق.',
  'mail.hello': 'مرحبا،',
  // {name} is the name the admin typed for the invited person
  'mail.helloName': 'مرحبا {name}،',
  'mail.invited.subject': 'إنت مدعو لاستخدام fillmycheque',
  'mail.invited.text': 'إنت مدعو لاستخدام fillmycheque عشان تعبّي شيكاتك بنفسك. أعدّ كلمة المرور عشان تبدأ:',
  'mail.locked.notYou': 'إذا ما كنت إنت، غيّر كلمة المرور أول ما تقدر تسجّل الدخول مرة ثانية، ورد على هذا الإيميل عشان تبلّغ المسؤول.',
  'mail.locked.ok': 'إذا كنت إنت، انتظر شوي وحاول مرة ثانية.',
  'mail.locked.subject': 'تم إيقاف تسجيل الدخول لحسابك في fillmycheque مؤقتاً',
  'mail.locked.text': 'صارت عدة محاولات بكلمة مرور غلط على حسابك في fillmycheque، فتسجيل الدخول متوقف لفترة.',
  'mail.openApp': 'افتح fillmycheque',
  'mail.pwChanged.notYou': 'إذا ما كنت إنت، تواصل مع المسؤول بالرد على هذا الإيميل.',
  'mail.pwChanged.ok': 'إذا كنت إنت، ما تحتاج تسوي شي ثاني.',
  'mail.pwChanged.subject': 'تم تغيير كلمة المرور في fillmycheque',
  'mail.pwChanged.text': 'تم تغيير كلمة المرور لحسابك في fillmycheque قبل شوي.',
  // security warning: keep "do not share this code" exactly
  'mail.pwchange.ignore': 'إذا ما طلبت تغيير كلمة المرور، لا تشارك هذا الرمز مع أي أحد. غيّر كلمة المرور ورد على هذا الإيميل عشان تبلّغ المسؤول.',
  'mail.pwchange.intro': 'استخدم هذا الرمز لتأكيد كلمة المرور الجديدة:',
  'mail.pwchange.subject': 'أكّد تغيير كلمة المرور في fillmycheque',
  'mail.reset.intro': 'استخدم هذا الرمز لإعادة تعيين كلمة المرور:',
  'mail.reset.subject': 'رمز إعادة تعيين كلمة المرور في fillmycheque',
  'mail.setup.intro': 'استخدم هذا الرمز لإعداد كلمة المرور:',
  'mail.setup.subject': 'رمز الإعداد في fillmycheque',
  'mail.setupLink': 'إعداد كلمة المرور',
  'mail.signin.ignore': 'إذا ما حاولت تسجّل الدخول، تقدر تتجاهل هذا الإيميل؛ يمكن أحد كتب إيميلك بالغلط.',
  'mail.signin.intro': 'رمز تسجيل الدخول:',
  'mail.signin.subject': 'رمز تسجيل الدخول إلى fillmycheque',
  // {note} is the note the admin typed
  'mail.support.note': 'ملاحظة من المسؤول: {note}',
  'mail.support.subject': 'تم تحديث قالب في حسابك على fillmycheque',
  'mail.support.test': 'لو سمحت جرّبه على ورقة عادية أول قبل ما تطبع على شيك حقيقي. تقدر تتراجع عن التغيير من قائمة القوالب خلال 30 يوم.',
  // {templateName} is the template's name; keep the quotation marks around it
  'mail.support.text': 'المسؤول عدّل أو أضاف قالب شيك في حسابك: «{templateName}».',

  // --- Main app: amount in words ---
  'app.words.applied': 'تم – الشيك الحين يستخدم كتابتك.',
  'app.words.automatic': 'رجعنا للكتابة التلقائية.',
  'app.words.needAmount': 'أدخل مبلغ صحيح أول.',
  'app.words.reset': 'المبلغ تغيّر – الكتابة رجعت تلقائية. عدّلها مرة ثانية إذا احتجت.',
  'app.words.typeHint': 'اكتب صيغتك، وبعدين اضغط ✓ (أو Enter) عشان تنحط على الشيك.'
});
