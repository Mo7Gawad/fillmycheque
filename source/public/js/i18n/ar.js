/*
 * fillmycheque - Arabic interface text (Modern Standard Arabic)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

/*
 * Translators: replace the values only, in formal Modern Standard Arabic.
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
  'fmt.dur.s#few': '{count} ثوانٍ',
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
  'fmt.words.days#two': 'يومان',
  'fmt.words.days#few': '{count} أيام',
  'fmt.words.days#many': '{count} يومًا',
  'fmt.words.days#other': '{count} يوم',
  'fmt.words.hours#zero': '{count} ساعة',
  'fmt.words.hours#one': 'ساعة واحدة',
  'fmt.words.hours#two': 'ساعتان',
  'fmt.words.hours#few': '{count} ساعات',
  'fmt.words.hours#many': '{count} ساعة',
  'fmt.words.hours#other': '{count} ساعة',
  // {hours} and {minutes} are already worded, e.g. "1 hour 5 minutes"
  'fmt.words.hoursMinutes': '{hours} و{minutes}',
  'fmt.words.minutes#zero': '{count} دقيقة',
  'fmt.words.minutes#one': 'دقيقة واحدة',
  'fmt.words.minutes#two': 'دقيقتان',
  'fmt.words.minutes#few': '{count} دقائق',
  'fmt.words.minutes#many': '{count} دقيقة',
  'fmt.words.minutes#other': '{count} دقيقة',
  'fmt.words.underMinute': 'أقل من دقيقة',

  // --- Error and status messages ---
  // {share} is a percentage such as "85 %"
  'err.allowanceNear': 'استخدمت {share} من حصة الحفظ لهذا الشهر. يتوقف الحفظ عند نفادها ويُستأنف في الشهر القادم، أما الطباعة فمتاحة دائمًا.',
  'err.badCode': 'الرمز غير صحيح. تحقق من أحدث رسالة بريد إلكتروني وحاول مرة أخرى.',
  // {tries} is "2 tries left" (err.badCode.triesLeft)
  'err.badCode.tries': 'الرمز غير صحيح. {tries} لهذا الرمز.',
  'err.badCode.triesLeft#zero': 'لم تتبقَّ أي محاولة',
  'err.badCode.triesLeft#one': 'تتبقى محاولة واحدة',
  'err.badCode.triesLeft#two': 'تتبقى محاولتان',
  'err.badCode.triesLeft#few': 'تتبقى {count} محاولات',
  'err.badCode.triesLeft#many': 'تتبقى {count} محاولة',
  'err.badCode.triesLeft#other': 'تتبقى {count} محاولة',
  'err.badCredentials': 'البريد الإلكتروني أو كلمة المرور غير صحيحة.',
  'err.codeCancelled.flow': 'أُلغي هذا الرمز بعد محاولات كثيرة. أرسل رمزًا جديدًا للمحاولة مرة أخرى.',
  'err.codeCancelled.signin': 'أُلغي هذا الرمز بعد محاولات كثيرة. سجّل الدخول مرة أخرى للحصول على رمز جديد.',
  'err.codeExpired': 'انتهت صلاحية هذا الرمز. صلاحية الرموز 5 دقائق.',
  'err.flowExpired.flow': 'انتهت مهلة هذه الخطوة. أدخل بريدك الإلكتروني مرة أخرى للحصول على رمز جديد.',
  'err.flowExpired.signin': 'انتهت مهلة تسجيل الدخول. أدخل كلمة المرور مرة أخرى للحصول على رمز جديد.',
  'err.invalidInput': 'بعض البيانات غير صالحة. راجعها وحاول مرة أخرى.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.flow': 'قُفل حسابك لمدة {wait} بعد محاولات خاطئة كثيرة. أرسلنا إليك تحذيرًا بالبريد الإلكتروني. إن لم تكن أنت، فالرسالة توضح كيفية تغيير كلمة المرور.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.signin': 'قُفل تسجيل الدخول لمدة {wait} بعد محاولات خاطئة كثيرة. أرسلنا إليك تحذيرًا بالبريد الإلكتروني. إن لم تكن أنت، فالرسالة توضح كيفية تغيير كلمة المرور.',
  'err.mailUnavailable': 'تعذّر إرسال البريد الإلكتروني الآن. حاول مرة أخرى بعد بضع دقائق.',
  'err.notConfigured': 'لم يُجهَّز النظام بعد. حاول مرة أخرى لاحقًا.',
  'err.offline': 'أنت غير متصل بالإنترنت. تحقق من اتصالك وحاول مرة أخرى.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.flow': 'محاولات خاطئة كثيرة. حاول مرة أخرى بعد {wait}.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.signin': 'محاولات خاطئة كثيرة. أُوقف تسجيل الدخول مؤقتًا لمدة {wait}.',
  'err.rateLimited': 'طلبات كثيرة خلال وقت قصير. يُرجى الانتظار {wait} ثم المحاولة مرة أخرى.',
  'err.rateLimited.month': 'استنفدت حصة الحفظ لحسابك هذا الشهر. يُستأنف الحفظ بعد {wait}. الطباعة لا تزال متاحة.',
  'err.rateLimited.month.save': 'استنفدت حصة الحفظ لحسابك هذا الشهر. يُستأنف الحفظ بعد {wait}. الطباعة لا تزال متاحة. تعديلاتك باقية ومحفوظة على هذا الجهاز.',
  'err.rateLimited.save': 'طلبات كثيرة خلال وقت قصير. يُرجى الانتظار {wait} ثم المحاولة مرة أخرى. تعديلاتك باقية ومحفوظة على هذا الجهاز.',
  'err.resendWait': 'أُرسل رمز قبل لحظات. يمكنك طلب رمز جديد بعد {wait}.',
  'err.server': 'حدث خطأ من جانبنا. حاول مرة أخرى بعد دقيقة.',
  'err.servicePaused': 'الحفظ متوقف حتى الشهر القادم (بلغ الحد المجاني). الطباعة لا تزال متاحة، وتعديلاتك محفوظة على هذا الجهاز.',
  'err.signedOut': 'سُجّل خروجك. سجّل الدخول مرة أخرى لحفظ القوالب. ما كتبته لا يزال موجودًا.',
  'err.tooManyCodes': 'طُلبت رموز كثيرة. حاول مرة أخرى بعد {wait}.',
  'err.weakPassword': 'كلمة المرور هذه لا تستوفي الشروط أدناه.',

  // --- Field validation ---
  'field.code': 'أدخل الرمز المكوّن من 6 أرقام الوارد في البريد الإلكتروني.',
  'field.email': 'أدخل عنوان بريد إلكتروني صالحًا.',
  'field.name': 'أدخل اسمك (حتى 60 حرفًا).',
  'field.note': 'يمكن أن تصل الملاحظة إلى 140 حرفًا.',
  'field.password': 'أدخل كلمة المرور.',

  // --- Common words and buttons ---
  // button
  'common.cancel': 'إلغاء',
  // button
  'common.continue': 'متابعة',
  // a button held during a wait, e.g. "Sign in (in 14:32)"; {wait} is "in 14:32"
  'common.heldButton': '{label} ({wait})',
  'common.loading': 'جارٍ التحميل…',
  // button
  'common.ok': 'حسنًا',
  'common.optional': '(اختياري)',
  // button
  'common.save': 'حفظ',
  // short confirmation after saving
  'common.saved': 'تم الحفظ',
  // button
  'common.tryAgain': 'إعادة المحاولة',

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
  'auth.password.met': '(مستوفى)',
  'auth.password.noMatch': 'كلمتا المرور غير متطابقتين بعد',
  // screen reader note after a rule that is not met
  'auth.password.notMet': '(غير مستوفى)',
  'auth.password.ruleEmailName': 'تحتوي على اسم بريدك الإلكتروني',
  // {min} is the minimum length, {n} the number of characters typed
  'auth.password.ruleLength': '{min} أحرف على الأقل ({n})',
  'auth.password.ruleNoEmailName': 'لا تحتوي على اسم بريدك الإلكتروني',
  'auth.password.ruleNotCommon': 'ليست كلمة مرور شائعة',
  // button that shows the typed password
  'auth.password.show': 'إظهار',
  // {level} is Weak, Fair, Good or Strong
  'auth.password.strength': 'القوة: {level}',
  'auth.password.strengthNone': 'القوة: -',
  // read by screen readers after Show/Hide
  'auth.password.toggleSuffix': 'كلمة المرور',

  // --- Email code step (sign-in, set-up, reset) ---
  'auth.code.cancelled': 'أُلغي الرمز.',
  // screen reader name of the other boxes
  'auth.code.digit': 'الرقم {n} من {total}',
  'auth.code.expired': 'انتهت صلاحية الرمز.',
  // {time} is a countdown such as 4:12
  'auth.code.expiresIn': 'تنتهي صلاحية الرمز خلال {time}',
  // screen reader name of the first box; {label} is the field label, {total} is 6
  'auth.code.firstDigit': '{label}، الرقم 1 من {total}',
  // label of the six code boxes
  'auth.code.label': 'رمز من 6 أرقام',
  'auth.code.newSent': 'رمز جديد في الطريق إليك. قد يستغرق وصوله دقيقة؛ تحقق من مجلد الرسائل غير المرغوب فيها أيضًا.',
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
  'time.now': 'الآن',
  // {time} is a clock time such as 08:10
  'time.today': 'اليوم {time}',
  'time.todayCap': 'اليوم',
  // {time} is a clock time such as 18:20
  'time.yesterday': 'أمس {time}',
  'time.yesterdayCap': 'أمس',

  // --- Profile pages (shared by users and the admin) ---
  // label of the name field
  'profile.name': 'الاسم',
  'profile.noSignins': 'لا توجد عمليات تسجيل دخول لعرضها.',
  // after the password heading, {date} is a short date
  'profile.passwordChanged': 'آخر تغيير في {date}',
  // badge next to the current device in the sign-in list
  'profile.thisDevice': 'هذا الجهاز',

  // --- Language switcher ---
  // label of the language select (read by screen readers)
  'lang.label': 'اللغة',

  // --- Page titles (browser tab) ---
  'title.admin': 'المسؤول · fillmycheque',
  'title.adminSetup': 'إعداد حساب المسؤول · fillmycheque',
  'title.adminSignin': 'دخول المسؤول · fillmycheque',
  'title.app': 'طباعة شيك · fillmycheque',
  'title.notFound': 'الصفحة غير موجودة · fillmycheque',
  'title.request': 'طلب الوصول · fillmycheque',
  'title.reset': 'نسيت كلمة المرور · fillmycheque',
  'title.setup': 'إعداد كلمة المرور · fillmycheque',
  'title.signin': 'تسجيل الدخول · fillmycheque',

  // --- Sign-in, request access, set-up and reset pages ---
  // link or button back to the sign-in page
  'auth.backToSignin': 'العودة إلى تسجيل الدخول',
  'auth.code.checkEmail': 'تحقق من بريدك الإلكتروني',
  // link back to the email step
  'auth.code.differentEmail': 'استخدام بريد إلكتروني آخر',
  // button
  'auth.code.sendNew': 'إرسال رمز جديد',
  // button
  'auth.code.verify': 'تحقق',
  'auth.confirmPassword': 'تأكيد كلمة المرور',
  // label of the email field
  'auth.email': 'البريد الإلكتروني',
  'auth.newPassword': 'كلمة المرور الجديدة',
  'auth.passwordLead': 'يمكنك استخدام عبارات مرور طويلة ومسافات (حتى 128 حرفًا).',
  'auth.passwordsDiffer': 'كلمتا المرور غير متطابقتين. اكتب كلمة المرور نفسها في الحقلين.',
  'auth.request.doneNote': 'عادةً خلال يوم واحد. لا حاجة إلى إرسال الطلب مرة أخرى.',
  // {email} is the address the person typed
  'auth.request.doneText': 'عند الموافقة، ستصلك رسالة على {email} تتضمن رابطًا لإعداد كلمة المرور.',
  'auth.request.doneTitle': 'أُرسل طلبك إلى المسؤول',
  'auth.request.lead': 'يوافق المالك على كل شخص يدويًا.',
  'auth.request.name': 'اسمك',
  'auth.request.note': 'ملاحظة قصيرة للمسؤول',
  // button
  'auth.request.submit': 'إرسال الطلب',
  'auth.request.title': 'طلب الوصول',
  // {email} is the address the person typed
  'auth.reset.codeSent': 'إذا كان هناك حساب مرتبط بـ {email}، فقد أرسلنا رمزًا من 6 أرقام.',
  'auth.reset.continue': 'المتابعة إلى fillmycheque',
  'auth.reset.doneText': 'سُجّل الخروج من الأجهزة الأخرى. أرسلنا إليك تأكيدًا بالبريد الإلكتروني.',
  'auth.reset.doneTitle': 'تم تغيير كلمة المرور',
  'auth.reset.lead': 'أدخل بريدك الإلكتروني وسنرسل إليك رمزًا من 6 أرقام لاختيار كلمة مرور جديدة.',
  'auth.reset.passwordLead': 'عند الحفظ يُسجَّل خروجك من أجهزتك الأخرى.',
  'auth.reset.passwordTitle': 'اختر كلمة مرور جديدة',
  // button
  'auth.reset.save': 'حفظ كلمة المرور الجديدة',
  'auth.reset.step1': '1 · البريد الإلكتروني',
  'auth.reset.step2': '2 · الرمز',
  'auth.reset.step3': '3 · كلمة المرور الجديدة',
  'auth.reset.step4': '4 · تم',
  'auth.reset.title': 'نسيت كلمة المرور',
  // button
  'auth.saveAndSignin': 'حفظ وتسجيل الدخول',
  // button
  'auth.sendCode': 'إرسال الرمز',
  // {link} is the "Forgot password" link
  'auth.setup.already': 'هل أعددت كلمة المرور من قبل؟ {link}',
  // {email} is the address the person typed
  'auth.setup.codeSent': 'إذا كان {email} معتمدًا ولم تُعَدّ له كلمة مرور بعد، فقد أرسلنا رمزًا من 6 أرقام.',
  'auth.setup.codeTitle': 'أدخل الرمز',
  'auth.setup.forgotLink': 'نسيت كلمة المرور',
  'auth.setup.lead': 'تمت الموافقة على وصولك. أدخل بريدك الإلكتروني للحصول على رمز.',
  'auth.setup.passwordTitle': 'اختر كلمة مرور',
  'auth.setup.title': 'إعداد كلمة المرور',
  // {email} is the masked address, e.g. a•••@example.com
  'auth.signin.codeSent': 'أرسلنا رمزًا من 6 أرقام إلى {email}. قد يستغرق وصوله دقيقة؛ تحقق من مجلد الرسائل غير المرغوب فيها أيضًا.',
  'auth.signin.forgot': 'نسيت كلمة المرور؟',
  'auth.signin.lead': 'سجّل الدخول ببريدك الإلكتروني وكلمة المرور، ثم سنرسل إليك رمزًا من 6 أرقام.',
  // {link} is the "Request access" link
  'auth.signin.newHere': 'مستخدم جديد؟ {link}',
  'auth.signin.notice.deleted': 'حُذف حسابك وجميع بياناته. ومُسحت أيضًا صورك ومسوداتك على هذا الجهاز.',
  'auth.signin.notice.loggedOutAll': 'سُجّل خروجك من جميع الأجهزة.',
  'auth.signin.password': 'كلمة المرور',
  'auth.signin.privacy': 'اسم المستفيد والمبلغ والتاريخ التي تكتبها لا تغادر جهازك أبدًا.',
  'auth.signin.requestAccess': 'طلب الوصول',
  // button
  'auth.signin.submit': 'تسجيل الدخول',
  // button
  'auth.signin.verify': 'تحقق وسجّل الدخول',
  // step indicator, e.g. "Step 1 of 2"
  'auth.step': 'الخطوة {n} من {total}',
  // stands in for the address until the page fills it in
  'auth.thisEmail': 'هذا البريد الإلكتروني',

  // --- Page not found ---
  'notFound.signin': 'الانتقال إلى تسجيل الدخول',
  'notFound.text': 'الصفحة المطلوبة غير موجودة أو نُقلت.',
  'notFound.title': 'الصفحة غير موجودة',

  // --- Admin messages ---
  // {share} is a percentage such as "85 %"
  'admin.err.allowanceNear': 'استخدمت تعديلات الدعم {share} من حصة حفظ المسؤول لهذا الشهر. لا يتأثر حفظ المستخدمين لبياناتهم.',
  // {tip} is the clock tip
  'admin.err.badCode': 'الرمز غير صحيح. {tip}',
  'admin.err.badCode.setup': 'الرمز غير صحيح. تأكد من ضبط وقت الهاتف تلقائيًا.',
  // {tries} is "2 tries left", {tip} the clock tip
  'admin.err.badCode.tries': 'الرمز غير صحيح. {tries} قبل القفل لمدة 15 دقيقة. {tip}',
  'admin.err.badCredentials.forgot': 'البيانات غير صحيحة. تحقق من البريد الإلكتروني ورمز تطبيق المصادقة ورمز الاسترداد.',
  'admin.err.badCredentials.setup': 'رمز الإعداد أو البريد الإلكتروني للمسؤول غير صحيح.',
  'admin.err.badPassword': 'كلمة المرور الحالية غير صحيحة.',
  'admin.err.clockTip': 'تلميح: تأكد من ضبط ساعة الهاتف تلقائيًا.',
  'admin.err.confirmMismatch': 'البريد الإلكتروني الذي كتبته لا يطابق بريد هذا المستخدم.',
  'admin.err.confirmRequired': 'حدّد «أدرك أن نسخته الحالية ستُستبدل» للكتابة فوقها.',
  'admin.err.conflict': 'حفظ المستخدم هذا القالب في أثناء ذلك. أعد تحميله لرؤية نسخته، ثم أجرِ تعديلك مرة أخرى.',
  'admin.err.editNotAllowed': 'لا يسمح المستخدم للمسؤول بتعديل المواضع والأحجام.',
  'admin.err.emailTaken': 'هذا البريد الإلكتروني مرتبط بحساب أو طلب قائم.',
  'admin.err.flowExpired': 'انتهت مهلة تسجيل الدخول. أدخل كلمة المرور مرة أخرى.',
  'admin.err.flowExpired.forgot': 'انتهت مهلة هذه الخطوة. ابدأ إعادة تعيين كلمة المرور من جديد.',
  'admin.err.flowExpired.setup': 'انتهت مهلة خطوة الإعداد هذه. ابدأ من جديد برمز الإعداد.',
  'admin.err.invalidPhoto': 'تعذّرت قراءة هذه الصورة. استخدم صورة JPG أو PNG؛ وسيُصغَّر حجمها إلى 400 KB.',
  'admin.err.invalidState': 'تغيّر هذا المستخدم في أثناء ذلك (ربما في علامة تبويب أخرى). حُدّثت القائمة.',
  // {wait} is a short duration
  'admin.err.locked': 'قُفل تسجيل الدخول لمدة {wait} بعد محاولات خاطئة كثيرة.',
  'admin.err.nameTaken': 'لدى المستخدم قالب بهذا الاسم بالفعل.',
  'admin.err.notFound': 'هذا العنصر لم يعد موجودًا. حُدّثت القائمة.',
  'admin.err.photoNotAllowed': 'لا يسمح المستخدم للمسؤول بعرض صورة الشيك أو استبدالها.',
  'admin.err.photoNotOnline': 'يحتفظ المستخدم بهذه الصورة على جهازه فقط، لذا لا توجد نسخة في الحساب لاستبدالها.',
  // {wait} is a wait in words
  'admin.err.rateLimited.kept': 'طلبات كثيرة خلال وقت قصير. يُرجى الانتظار {wait} ثم المحاولة مرة أخرى. ما أدخلته لا يزال موجودًا.',
  // {wait} is a wait in words
  'admin.err.rateLimited.month': 'استنفدت تعديلات الدعم حصة حفظ المسؤول لهذا الشهر. تُستأنف بعد {wait}. تعديلاتك لا تزال في المحرر، ولم يتغير شيء لدى المستخدم.',
  'admin.err.servicePaused': 'الحفظ متوقف حتى الشهر القادم لأن حد التخزين الشهري أوشك على النفاد. تعديلاتك لا تزال في المحرر، ولم يتغير شيء لدى المستخدم.',
  'admin.err.setupClosed': 'الإعداد مغلق. حساب المسؤول مُعدّ بالفعل.',
  'admin.err.signedOut': 'سُجّل خروجك. سجّل الدخول مرة أخرى للمتابعة.',
  'admin.err.stepupCancelled': 'أُلغي الإجراء. لم يتغير شيء.',
  'admin.err.stepupRequired': 'يتطلب هذا رمزًا جديدًا من Microsoft Authenticator.',
  'admin.err.supportNotStarted': 'انتهى وضع الدعم. افتح قوالب المستخدم مرة أخرى من صفحة المستخدمين.',
  'admin.err.templateLimit': 'لدى المستخدم 20 قالبًا بالفعل. اكتب فوق أحدها بدلًا من حفظ نسخة جديدة.',
  'admin.err.tooLarge': 'هذه الصورة كبيرة جدًا حتى بعد تصغيرها. اختر صورة أخرى.',
  'admin.err.userLimit': 'بلغ عدد المستخدمين الحد الأقصى. احذف حسابًا قبل إضافة آخر.',
  'admin.field.code': 'أدخل الرمز المكوّن من 6 أرقام من Microsoft Authenticator.',
  'admin.field.email': 'أدخل عنوان بريد إلكتروني صالحًا.',
  'admin.field.fields': 'أحد المواضع خارج النطاق المسموح به.',
  'admin.field.name': 'أدخل اسمًا (حتى 60 حرفًا).',
  'admin.field.newEmail': 'أدخل بريدًا إلكترونيًا جديدًا صالحًا يختلف عن الحالي.',
  'admin.field.note': 'يمكن أن تصل الملاحظة إلى 200 حرف.',
  'admin.field.nudge': 'يجب أن تكون الإزاحة بين -20 و20 مم.',
  'admin.field.password': 'أدخل كلمة المرور.',
  'admin.field.recoveryCode': 'أدخل رمز استرداد بالصيغة XXXX-XXXX.',
  'admin.field.token': 'أدخل رمز الإعداد.',

  // --- Admin recovery codes ---
  'admin.codes.copied': 'تم النسخ. الصقها في مدير كلمات المرور.',
  // button
  'admin.codes.copy': 'نسخ',
  'admin.codes.copyFailed': 'تعذّر النسخ هنا. استخدم «تنزيل ملف .txt» أو «طباعة» بدلًا من ذلك.',
  // button
  'admin.codes.download': 'تنزيل ملف .txt',
  'admin.codes.downloadLink': 'تنزيل',
  // {file} is the file name
  'admin.codes.downloaded': 'نُزّل الملف {file}. انقله إلى مكان آمن.',
  'admin.codes.eachOnce': 'كل رمز يُستخدم مرة واحدة.',
  // {date} is yyyy-mm-dd
  'admin.codes.fileCreated': 'تاريخ الإنشاء {date}',
  'admin.codes.fileLine1': 'كل رمز يُستخدم مرة واحدة فقط. احفظ هذا الملف في مكان آمن وخاص.',
  'admin.codes.fileLine2': 'استخدم رمزًا لتسجيل الدخول عندما لا يكون هاتفك معك، أو مع',
  'admin.codes.fileLine3': 'رمز تطبيق المصادقة لإعادة تعيين كلمة مرور المسؤول.',
  // first line of the downloaded file
  'admin.codes.fileTitle': 'fillmycheque - رموز استرداد حساب المسؤول',
  // {n} codes left of {total}
  'admin.codes.left': 'استُخدم رمز استرداد. يتبقى لديك {n} من {total}.',
  // {n} codes left of {total}, 3 or fewer
  'admin.codes.leftLow': 'استُخدم رمز استرداد. يتبقى لديك {n} من {total}. أنشئ رموزًا جديدة من ملفك الشخصي قريبًا.',
  'admin.codes.listLabel': 'رموز الاسترداد',
  'admin.codes.oldGone': 'رموزك القديمة لم تعد صالحة.',
  'admin.codes.once': 'تُعرض مرة واحدة فقط.',
  // button
  'admin.codes.print': 'طباعة',
  'admin.codes.printTitle': 'fillmycheque - رموز استرداد حساب المسؤول. كل رمز يُستخدم مرة واحدة فقط. احفظ هذه الصفحة في مكان آمن.',
  'admin.codes.saved': 'حفظتها في مكان آمن',

  // --- Admin sign-in and console ---
  'admin.audit.action': 'الإجراء',
  'admin.audit.allUsers': 'جميع المستخدمين',
  'admin.audit.caption': 'أحداث التدقيق',
  // button
  'admin.audit.clear': 'مسح عوامل التصفية',
  'admin.audit.details': 'التفاصيل',
  'admin.audit.filters': 'عوامل التصفية',
  'admin.audit.lead': 'كل إجراءات المسؤول وعمليات تسجيل الدخول، الأحدث أولًا. للقراءة فقط؛ لا يتضمن أي شيء هنا رموزًا أو كلمات مرور أو نص شيكات.',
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
  'admin.email': 'البريد الإلكتروني للمسؤول',
  'admin.forgot.codeLabel': 'رمز Microsoft Authenticator',
  'admin.forgot.lead': 'لا يُستخدم البريد الإلكتروني. أثبت هويتك بكليهما:',
  'admin.forgot.note': 'يُستهلك رمز الاسترداد هذا، ويُسجَّل الخروج من الجلسات الأخرى.',
  'admin.forgot.recovery': 'رمز استرداد واحد',
  // button
  'admin.forgot.submit': 'المتابعة إلى كلمة المرور الجديدة',
  'admin.forgot.title': 'المسؤول · نسيت كلمة المرور',
  'admin.loggedOut': 'سُجّل خروجك.',
  // button
  'admin.logout': 'تسجيل الخروج',
  'admin.meters.label': 'الاستخدام',
  'admin.nav.analytics': 'التحليلات',
  'admin.nav.audit': 'سجل التدقيق',
  'admin.nav.label': 'المسؤول',
  'admin.nav.profile': 'الملف الشخصي',
  'admin.nav.users': 'المستخدمون',
  'admin.nav.workspace': 'شيكاتي',
  // read by screen readers after "My cheques"
  'admin.nav.workspaceNote': '(يفتح صفحة الطباعة)',
  'admin.newpw.lead': 'سيُسجَّل دخولك على هذا الجهاز، ويُسجَّل الخروج من جلسات المسؤول الأخرى.',
  'admin.newpw.title': 'اختر كلمة مرور جديدة للمسؤول',
  'admin.passwordReset': 'تم تغيير كلمة المرور. سُجّل الخروج من الجلسات الأخرى.',
  'admin.passwordsDiffer': 'كلمتا المرور غير متطابقتين.',
  'admin.profile.openFailed': 'تعذّر فتح الملف الشخصي الآن. أعد تحميل الصفحة للمحاولة مرة أخرى.',
  'admin.session.endAlert': 'تنتهي جلسة المسؤول قريبًا (الحد 4 ساعات).',
  // {time} is the time left
  'admin.session.endWarn': 'تنتهي جلسة المسؤول بعد {time} (الحد 4 ساعات). أكمل ما تعمل عليه؛ ستحتاج إلى تسجيل الدخول مرة أخرى.',
  // {time} is the time left, e.g. "3 h 12 min"
  'admin.session.endsIn': 'تنتهي الجلسة بعد {time}',
  'admin.session.idleAlert': 'سيُسجَّل خروجك قريبًا لعدم وجود أي نشاط منذ مدة.',
  // {time} is the time left
  'admin.session.idleWarn': 'سيُسجَّل خروجك بعد {time} لعدم وجود أي نشاط منذ مدة.',
  'admin.session.underMinute': 'أقل من دقيقة',
  // keep “fillmycheque · admin” as it is: it is the name shown in the app
  'admin.signin.codeLead': 'افتح التطبيق وابحث عن “fillmycheque · admin”. تتغير الرموز كل 30 ثانية.',
  'admin.signin.codeTitle': 'أدخل الرمز المكوّن من 6 أرقام من Microsoft Authenticator',
  'admin.signin.lead': 'سجّل الدخول بالبريد الإلكتروني للمسؤول وكلمة المرور، ثم برمز من Microsoft Authenticator.',
  'admin.signin.recoveryCode': 'رمز الاسترداد',
  'admin.signin.recoveryLead': 'اكتب أحد رموز الاسترداد التي حفظتها عند إعداد تطبيق المصادقة.',
  'admin.signin.recoveryTitle': 'استخدام رمز استرداد',
  'admin.signin.recoveryWarn': 'كل رمز استرداد يُستخدم مرة واحدة. بعد تسجيل الدخول سترى عدد المتبقي من 10؛ استبدل تطبيق المصادقة أو أنشئ رموزًا جديدة من ملفك الشخصي.',
  'admin.signin.sessionNote': 'تنتهي جلسات المسؤول بعد 4 ساعات، أو بعد 30 دقيقة دون نشاط.',
  // button
  'admin.signin.submit': 'تسجيل الدخول كمسؤول',
  'admin.signin.useCode': 'استخدام رمز تطبيق المصادقة بدلًا من ذلك',
  'admin.signin.useRecovery': 'هاتفك ليس معك؟ استخدم رمز استرداد بدلًا من ذلك',
  'admin.skip': 'الانتقال إلى المحتوى',
  // button
  'admin.staySignedIn': 'البقاء متصلًا',
  'admin.stepup.action.approve': 'الموافقة',
  'admin.stepup.action.block': 'الحظر',
  'admin.stepup.action.email': 'تغيير البريد الإلكتروني',
  'admin.stepup.action.invite': 'دعوة شخص',
  'admin.stepup.action.other': 'هذا الإجراء',
  'admin.stepup.action.remove': 'حذف مستخدم',
  'admin.stepup.action.support': 'فتح وضع الدعم',
  'admin.stepup.action.unblock': 'إلغاء الحظر',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.text': '{action} يتطلب رمزًا جديدًا من Microsoft Authenticator.',
  // {action} is one of the admin.stepup.action texts, {min} is a short duration such as "23 min"
  'admin.stepup.textAge': '{action} يتطلب رمزًا جديدًا من Microsoft Authenticator (آخر رمز كان قبل {min}).',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.textUnderMinute': '{action} يتطلب رمزًا جديدًا من Microsoft Authenticator (آخر رمز كان قبل أقل من دقيقة).',
  'admin.stepup.title': 'أكّد هويتك',
  'admin.stepup.tryLater': 'ألغِ وحاول مرة أخرى لاحقًا.',
  'admin.support.bannerLabel': 'وضع الدعم',
  // tag after the brand name
  'admin.tag': 'المسؤول',
  // button
  'admin.users.inviteButton': '+ دعوة بالبريد الإلكتروني',
  'admin.users.tabsLabel': 'قوائم المستخدمين',
  'admin.users.title': 'المستخدمون',
  // screen reader name of the logo link
  'admin.wordmarkLabel': 'fillmycheque للمسؤول، المستخدمون',

  // --- Admin setup page ---
  'adminSetup.account': 'الحساب',
  'adminSetup.backToQr': 'العودة إلى رمز QR',
  'adminSetup.before': 'قبل أن تبدأ',
  // {admin} is the "Admin" tag
  'adminSetup.brand': 'إعداد fillmycheque {admin}',
  'adminSetup.checking': 'جارٍ التحقق من الإعداد…',
  'adminSetup.closedText': 'حساب المسؤول مُعدّ بالفعل، أو لم يُضبط رمز إعداد.',
  'adminSetup.closedTitle': 'الإعداد مغلق.',
  'adminSetup.codesTitle': 'احفظ رموز الاسترداد',
  // button
  'adminSetup.confirm': 'تأكيد',
  'adminSetup.confirmLead': 'أدخل الرمز المكوّن من 6 أرقام الذي يعرضه التطبيق الآن.',
  'adminSetup.confirmTitle': 'تأكد من أنه يعمل',
  'adminSetup.emailHint': 'العنوان المضبوط في ADMIN_EMAIL ضمن إعدادات الخادم.',
  // button
  'adminSetup.finish': 'إنهاء',
  'adminSetup.goSignin': 'الانتقال إلى دخول المسؤول',
  'adminSetup.key': 'المفتاح',
  'adminSetup.lead': 'إعداد لمرة واحدة لحساب المسؤول باستخدام Microsoft Authenticator. جهّز هاتفك.',
  'adminSetup.manualToggle': 'لا يمكنك المسح؟ أدخل الرمز يدويًا',
  'adminSetup.newPassword': 'كلمة مرور جديدة للمسؤول',
  'adminSetup.qrLabel': 'رمز QR لإضافة حساب مسؤول fillmycheque إلى Microsoft Authenticator',
  // {app} is "Microsoft Authenticator"
  'adminSetup.scan1': 'افتح {app}',
  // {plus} is the + button, {other} the menu entry
  'adminSetup.scan2': 'اضغط {plus} ← {other}',
  'adminSetup.scan3': 'امسح رمز QR هذا',
  // button
  'adminSetup.scanNext': 'أضفته – التالي',
  // menu entry in the authenticator app; use the wording the app shows in this language
  'adminSetup.scanOther': 'حساب آخر (Google، Facebook، إلخ.)',
  'adminSetup.scanTitle': 'أضف هذا الموقع إلى التطبيق',
  'adminSetup.timeBased': 'مستند إلى الوقت',
  'adminSetup.token': 'رمز الإعداد',
  'adminSetup.type': 'النوع',
  'adminSetup.wrongTip': 'الرمز خاطئ؟ تأكد من ضبط وقت الهاتف تلقائيًا.',

  // --- Admin usage meters ---
  'admin.meters.emails': 'رسائل البريد اليوم',
  // {limit} emails a day, {reserve} kept for codes
  'admin.meters.emailsNote': 'عند بلوغ {limit} يتوقف إرسال البريد حتى الغد. تُحجز آخر {reserve} رسالة لرموز تسجيل دخول المستخدمين.',
  'admin.meters.emailsUnknown': 'لم تستجب خدمة إرسال البريد، لذا عدد اليوم غير معروف.',
  'admin.meters.full': 'بلغ الحد',
  // {used} of {limit}, e.g. "12 / 100"
  'admin.meters.ofLimit': '{used} / {limit}',
  // {used} of {limit}, approximately
  'admin.meters.ofLimitApprox': '{used} / {limit} (تقريبًا)',
  'admin.meters.over': '(أكثر من 80%)',
  // a count of an unknown value
  'admin.meters.unknown': 'غير معروف',
  'admin.meters.writes': 'عمليات الكتابة في Blob هذا الشهر',
  // {limit} writes a month
  'admin.meters.writesNote': 'عند بلوغ {limit} يتوقف الحفظ حتى الشهر القادم (دون أي رسوم). الطباعة لا تزال متاحة.',

  // --- Admin users ---
  // button
  'admin.users.approve': 'موافقة',
  'admin.users.approved': 'تمت الموافقة على {email}. أرسلنا إليه رابطًا لإعداد كلمة المرور.',
  'admin.users.approvedNoMail': 'تمت الموافقة على {email}، لكن تعذّر إرسال رسالة رابط الإعداد. اطلب منه فتح الموقع واختيار «إعداد».',
  'admin.users.aria.approve': 'الموافقة على {email}',
  'admin.users.aria.block': 'حظر {email}',
  'admin.users.aria.changeEmail': 'تغيير البريد الإلكتروني لـ {email}',
  'admin.users.aria.open': 'فتح قوالب {email}',
  'admin.users.aria.reject': 'رفض {email}',
  'admin.users.aria.remove': 'حذف {email}',
  'admin.users.aria.unblock': 'إلغاء حظر {email}',
  'admin.users.aria.view': 'عرض قوالب {email}',
  // button
  'admin.users.block': 'حظر',
  'admin.users.blockActive': 'يُسجَّل خروجه من كل مكان فورًا، ولا يمكنه تسجيل الدخول حتى تلغي حظره. تُحفظ قوالبه.',
  'admin.users.blockPending': 'ينتقل طلبه إلى قائمة المحظورين، ولا يمكنه تقديم طلب جديد بهذا البريد حتى تلغي حظره. وكأي طلب، يُحذف بعد 30 يومًا من تقديمه.',
  'admin.users.blockTitle': 'حظر {email}؟',
  'admin.users.blocked': 'تم حظر {email}.',
  'admin.users.caption.active': 'المستخدمون النشطون',
  'admin.users.caption.blocked': 'المستخدمون المحظورون',
  'admin.users.caption.pending': 'المستخدمون قيد الانتظار',
  'admin.users.changeEmail': 'تغيير البريد الإلكتروني',
  // button
  'admin.users.changeEmailMenu': 'تغيير البريد الإلكتروني…',
  'admin.users.changeEmailNote': 'يُسجَّل خروجه من كل مكان، ويتلقى العنوانان رسالة بشأن التغيير. يسجّل الدخول بالعنوان الجديد وكلمة المرور الحالية.',
  'admin.users.col.actions': 'الإجراءات',
  'admin.users.col.email': 'البريد الإلكتروني',
  'admin.users.col.lastSignin': 'آخر تسجيل دخول',
  'admin.users.col.name': 'الاسم',
  'admin.users.col.note': 'الملاحظة',
  'admin.users.col.perms': 'يسمح للمسؤول…',
  'admin.users.col.requested': 'تاريخ الطلب',
  'admin.users.col.templates': 'القوالب',
  'admin.users.currentEmail': 'البريد الإلكتروني الحالي: {email}',
  'admin.users.emailChanged': 'تم تغيير البريد الإلكتروني من {from} إلى {to}.',
  'admin.users.empty.active': 'لا يوجد مستخدمون نشطون بعد. وافق على طلب أو ادعُ شخصًا بالبريد الإلكتروني.',
  'admin.users.empty.blocked': 'لا يوجد أي مستخدم محظور.',
  'admin.users.empty.pending': 'لا توجد طلبات قيد الانتظار. تظهر طلبات الوصول الجديدة هنا.',
  // label of the select that chooses the language of the invitation email
  'admin.users.inviteLang': 'لغة الرسالة',
  'admin.users.inviteNote': 'يصبح حسابه نشطًا فورًا. نرسل إليه رابطًا لإعداد كلمة المرور.',
  // button
  'admin.users.inviteSubmit': 'إرسال الدعوة',
  'admin.users.inviteTitle': 'دعوة بالبريد الإلكتروني',
  'admin.users.invited': 'أُرسلت الدعوة إلى {email}.',
  'admin.users.invitedNoMail': 'أُنشئ حساب لـ {email}، لكن تعذّر إرسال رسالة الدعوة. اطلب منه فتح الموقع واختيار «إعداد».',
  'admin.users.newEmail': 'البريد الإلكتروني الجديد',
  // button
  'admin.users.openTemplates': 'فتح القوالب',
  'admin.users.perm.canEdit': 'يمكنه تعديل المواضع والأحجام',
  'admin.users.perm.canPhoto': 'يمكنه عرض الصورة واستبدالها',
  'admin.users.perm.cannotEdit': 'لا يمكنه تعديل المواضع والأحجام',
  'admin.users.perm.cannotPhoto': 'لا يمكنه عرض الصورة',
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
  'admin.users.rejectText': 'يُحذف الطلب المقدَّم من {email}. لا تُرسل أي رسالة.',
  'admin.users.rejectTitle': 'رفض هذا الطلب؟',
  'admin.users.rejected': 'رُفض الطلب المقدَّم من {email}.',
  // button
  'admin.users.removeMenu': 'حذف…',
  // button
  'admin.users.removeSubmit': 'حذف المستخدم وجميع بياناته',
  'admin.users.removeTitle': 'حذف {email}؟',
  'admin.users.removeType': 'اكتب بريده الإلكتروني للتأكيد',
  'admin.users.removeTypeHint': 'اكتب: {email}',
  'admin.users.removeWarn': 'تُحذف جميع بياناته: الحساب وكل القوالب والصور المحفوظة في الحساب وقائمة النشاط. لا يمكن التراجع عن ذلك.',
  'admin.users.removed': 'تم حذف {email} وجميع بياناته.',
  'admin.users.tab.active': 'النشطون',
  'admin.users.tab.blocked': 'المحظورون',
  'admin.users.tab.pending': 'قيد الانتظار',
  // tab name with its count, e.g. "Pending (2)"
  'admin.users.tabLabel': '{name} ({count})',
  // button
  'admin.users.unblock': 'إلغاء الحظر',
  'admin.users.unblocked': 'أُلغي حظر {email}. يمكنه تسجيل الدخول مجددًا.',
  'admin.users.unblockedPending': 'أُلغي حظر {email}. عاد طلبه إلى قائمة الانتظار لتوافق عليه أو ترفضه.',
  // button
  'admin.users.viewOnly': 'عرض فقط',

  // --- Stored audit and activity details ---
  'detail.accessRestored': 'استُعيد الوصول',
  'detail.accountDeleted': 'حُذف الحساب وجميع بياناته',
  'detail.addedFrom': 'أُضيف كقالب جديد من «{name}»: {changes}',
  'detail.adminSetUp': 'أُعدّ حساب المسؤول باستخدام تطبيق مصادقة',
  // automatic text size
  'detail.auto': 'تلقائي',
  // a field and the axis X or Y, e.g. "Date X"
  'detail.axis': '{field} {axis}',
  // one position change, e.g. "Date X 12 → 13"
  'detail.change': '{what} {from} ← {to}',
  'detail.changedOnProfile': 'تم التغيير من صفحة الملف الشخصي',
  'detail.deletedByOwner': 'حذف صاحب الحساب حسابه',
  'detail.digest': 'أُرسل الملخص اليومي: {count} قيد الانتظار، {newCount} جديد',
  'detail.field.date': 'التاريخ',
  'detail.field.figures': 'المبلغ',
  'detail.field.nudge': 'الطباعة كاملة',
  'detail.field.payee': 'المستفيد',
  'detail.field.words1': 'المبلغ كتابةً',
  'detail.field.words2': 'المبلغ كتابةً - السطر 2',
  'detail.freshCode': 'استُخدم رمز جديد من تطبيق المصادقة',
  'detail.freshCodeNoMail': 'استُخدم رمز جديد من تطبيق المصادقة؛ تعذّر إرسال رسالة الموافقة',
  // {changes} lists the position changes
  'detail.fromTemplate': 'من «{name}»: {changes}',
  'detail.invitationSent': 'أُرسلت الدعوة',
  'detail.inviteNotSent': 'أُنشئ الحساب؛ تعذّر إرسال رسالة الدعوة',
  'detail.newRecoveryCodes': 'رموز استرداد جديدة؛ الرموز القديمة لم تعد صالحة',
  'detail.noChanges': 'لا تغييرات في المواضع',
  'detail.openedInSupport': 'فُتح في وضع الدعم',
  'detail.passwordRecovery': 'كلمة المرور + رمز الاسترداد',
  'detail.passwordTotp': 'كلمة المرور + تطبيق المصادقة',
  'detail.photoNotAllowed': 'لم تُحمَّل الصورة (غير مسموح)',
  'detail.photoReplaced': 'استُبدلت صورة الشيك',
  'detail.photoViewed': 'عُرضت صورة الشيك',
  'detail.previousAddress': 'العنوان السابق {email}؛ سُجّل الخروج من كل مكان',
  'detail.purge': 'التنظيف اليومي: طلبات قيد الانتظار {pending}، نسخ محفوظة {prev}، سجلات رموز {otp}، أحداث تدقيق {audit}، ملفات حسابات محذوفة {orphans}',
  'detail.recoveryForReset': 'استُخدم لإعادة تعيين كلمة المرور',
  'detail.recoveryForSignin': 'استُخدم لتسجيل الدخول',
  'detail.recoveryForTotp': 'استُخدم لاستبدال تطبيق المصادقة',
  'detail.replacedPhoto': 'استُبدلت صورة الشيك للقالب «{name}»',
  'detail.requestDeclined': 'رُفض طلب الوصول',
  'detail.resetWithFactors': 'إعادة تعيين بتطبيق المصادقة ورمز الاسترداد',
  // between two changes
  'detail.separator': '؛ ',
  'detail.signedOutAllDevices': 'سُجّل الخروج من جميع الأجهزة',
  'detail.signedOutEverywhere': 'سُجّل الخروج من كل مكان',
  // text size of a field, e.g. "Amount size"
  'detail.size': 'حجم {field}',
  'detail.supportEnded': 'انتهت جلسة الدعم',
  'detail.supportEndedUser': 'أنهى المسؤول المساعدة في قوالبك',
  'detail.supportStartedUser': 'فتح المسؤول قوالبك لمساعدتك',
  'detail.supportSwitched': 'انتهت ببدء الدعم لمستخدم آخر',
  'detail.totpReplaced': 'استُبدل تطبيق المصادقة',
  'detail.viewedPhoto': 'عُرضت صورة الشيك للقالب «{name}»',
  'detail.viewedTemplate': 'عُرض القالب «{name}»',

  // --- Admin audit log ---
  'admin.audit.a.adminLocked': 'إيقاف مؤقت أو قفل دخول المسؤول',
  'admin.audit.a.adminLogoutAll': 'خروج المسؤول من كل مكان',
  'admin.audit.a.adminPassword': 'تغيير كلمة مرور المسؤول',
  'admin.audit.a.adminSetup': 'إعداد حساب المسؤول',
  'admin.audit.a.adminSignin': 'دخول المسؤول',
  'admin.audit.a.approved': 'الموافقة على مستخدم',
  'admin.audit.a.blocked': 'حظر مستخدم',
  'admin.audit.a.deletedSelf': 'حذف المستخدم حسابه',
  'admin.audit.a.digest': 'إرسال الملخص اليومي',
  'admin.audit.a.emailChanged': 'تغيير بريد مستخدم',
  'admin.audit.a.invited': 'دعوة مستخدم',
  'admin.audit.a.overwrote': 'الكتابة فوق قالب',
  'admin.audit.a.purge': 'التنظيف اليومي',
  'admin.audit.a.recoveryNew': 'رموز استرداد جديدة',
  'admin.audit.a.recoveryUsed': 'استخدام رمز استرداد',
  'admin.audit.a.rejected': 'رفض طلب',
  'admin.audit.a.removed': 'حذف مستخدم',
  'admin.audit.a.replacedPhoto': 'استبدال صورة',
  'admin.audit.a.reverted': 'تراجع المستخدم عن تغيير المسؤول',
  'admin.audit.a.savedNew': 'حفظ نسخة جديدة',
  'admin.audit.a.supportEnded': 'إنهاء وضع الدعم',
  'admin.audit.a.supportStarted': 'بدء وضع الدعم',
  'admin.audit.a.totpReplaced': 'استبدال تطبيق المصادقة',
  'admin.audit.a.unblocked': 'إلغاء حظر مستخدم',
  'admin.audit.a.viewedPhoto': 'عرض صورة',
  'admin.audit.a.viewedTemplate': 'عرض قالب',
  'admin.audit.allActions': 'جميع الإجراءات',
  'admin.audit.group.admin': 'المسؤول',
  'admin.audit.group.support': 'وضع الدعم',
  'admin.audit.group.system': 'النظام',
  'admin.audit.group.users': 'المستخدمون',
  'admin.audit.lastDays#zero': 'آخر {count} يوم',
  'admin.audit.lastDays#one': 'آخر يوم',
  'admin.audit.lastDays#two': 'آخر يومين',
  'admin.audit.lastDays#few': 'آخر {count} أيام',
  'admin.audit.lastDays#many': 'آخر {count} يومًا',
  'admin.audit.lastDays#other': 'آخر {count} يوم',
  'admin.audit.lastYear': 'آخر سنة',
  'admin.audit.noEvents': 'لا توجد أحداث مطابقة لعوامل التصفية هذه.',
  'admin.audit.noOlder': 'لا توجد أحداث أقدم.',
  // {note} is the admin's note
  'admin.audit.note': 'ملاحظة «{note}»',
  // {from} and {to} are entry numbers
  'admin.audit.showing': 'عرض {from}–{to}، الأحدث أولًا',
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
  'app.pos.aria.pt': '{field}، حجم النص بالنقاط (فارغ = تلقائي)',
  // screen reader name, {field} is the row label
  'app.pos.aria.x': '{field}، أفقيًا (X) بالمليمتر',
  // screen reader name, {field} is the row label
  'app.pos.aria.y': '{field}، رأسيًا (Y) بالمليمتر',
  // automatic size, {n} is the size in use
  'app.pos.autoValue': 'تلقائي ({n})',
  // button
  'app.pos.backToAuto': 'العودة إلى الحجم التلقائي',
  // badge
  'app.pos.changedByAdmin': 'عدّله المسؤول',
  'app.pos.kept': 'أُبقي على القيمة السابقة.',
  'app.pos.label.date': 'التاريخ',
  'app.pos.label.figures': 'المبلغ بالأرقام (المربع)',
  'app.pos.label.payee': 'اسم المستفيد',
  'app.pos.label.words1': 'المبلغ كتابةً – السطر 1',
  'app.pos.label.words2': 'المبلغ كتابةً – السطر 2',
  'app.pos.locked': '🔒 مقفل – حدّد المربع للتعديل',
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
  'app.pos.rangeNudge': 'يجب أن تكون الإزاحة بين -{max} و{max} مم.',
  // {min} and {max} in mm
  'app.pos.rangeX': 'يجب أن يكون الموضع الأفقي (X) بين {min} و{max} مم.',
  // {min} and {max} in mm
  'app.pos.rangeY': 'يجب أن يكون الموضع الرأسي (Y) بين {min} و{max} مم.',
  'app.pos.sameAsLine1': 'مثل السطر 1',
  'app.pos.short.date': 'التاريخ',
  'app.pos.short.figures': 'المبلغ',
  // the shift of the whole print
  'app.pos.short.nudge': 'الإزاحة',
  'app.pos.short.payee': 'المستفيد',
  'app.pos.short.words1': 'الكتابة 1',
  'app.pos.short.words2': 'الكتابة 2',
  'app.pos.showAll': 'عرض الكل',
  'app.pos.showOne': 'عرض واحد',
  'app.pos.sizeSameAsLine1': 'حجم النص: مثل السطر 1',
  'app.pos.stepPt': 'الحجم بالنقاط',
  'app.pos.stepX': 'أفقيًا X',
  'app.pos.stepY': 'رأسيًا Y',
  'app.pos.unlocked': '🔓 غير مقفل – قيد التعديل',

  // --- Common ---
  // character counter, e.g. "22 / 200"
  'common.counter': '{n} / {max}',
  'common.done': 'تم',

  // --- Main app: templates ---
  'app.tpl.addedByAdmin': 'أضافه المسؤول',
  // {name} is the quoted template name in bold
  'app.tpl.adminAdded': 'أضاف المسؤول {name}. اطبع صفحة تجريبية على ورق عادي قبل استخدامه على شيك حقيقي.',
  'app.tpl.adminAddedOn': 'أضاف المسؤول {name} في {date}. اطبع صفحة تجريبية على ورق عادي قبل استخدامه على شيك حقيقي.',
  'app.tpl.adminChanged': 'عدّل المسؤول {name}. اطبع صفحة تجريبية على ورق عادي قبل استخدامه على شيك حقيقي.',
  'app.tpl.adminChangedOn': 'عدّل المسؤول {name} في {date}. اطبع صفحة تجريبية على ورق عادي قبل استخدامه على شيك حقيقي.',
  'app.tpl.adminSaved': 'حفظ المسؤول «{name}» {when}.',
  'app.tpl.aria.delete': 'حذف {name}',
  'app.tpl.aria.rename': 'إعادة تسمية {name}',
  'app.tpl.aria.revert': 'التراجع عن تغيير المسؤول في {name}',
  'app.tpl.aria.use': 'استخدام {name}',
  'app.tpl.cantLoad': 'تعذّر تحميل قوالبك الآن.',
  'app.tpl.conflictHint': 'إعادة التحميل تتجاهل تعديلاتك غير المحفوظة. أما الحفظ كنسخة فيحتفظ بالاثنين.',
  'app.tpl.conflictTitle': 'تغيّر هذا القالب منذ أن فتحته',
  // suggested name of a copy
  'app.tpl.copyName': '{name} (نسخة)',
  'app.tpl.create': 'إنشاء',
  'app.tpl.created': 'أُنشئ «{name}». اطبع صفحة تجريبية على ورق عادي، وعدّل عند الحاجة، ثم احفظ.',
  // {date} and {time} of a save
  'app.tpl.dateAt': '{date} الساعة {time}',
  // suggested name of a new template
  'app.tpl.defaultName': 'شيكي',
  'app.tpl.delete': 'حذف',
  'app.tpl.deleteText': 'تُحذف مواضعه وأي صورة محفوظة معه.',
  'app.tpl.deleteTitle': 'حذف «{name}»؟ لا يمكن التراجع عن ذلك.',
  'app.tpl.deleted': 'حُذف «{name}».',
  'app.tpl.draftRestored': 'استُعيدت تغييرات المواضع غير المحفوظة لـ «{name}» من زيارتك السابقة. احفظها، أو استخدم «إعادة التعيين إلى القالب».',
  'app.tpl.editedByAdmin': 'عدّله المسؤول',
  'app.tpl.gone': 'هذا القالب لم يعد موجودًا.',
  'app.tpl.goneRefreshed': 'هذا القالب لم يعد موجودًا. حُدّثت القائمة.',
  'app.tpl.gotIt': 'فهمت',
  // {time} is a short duration such as "5 min" or "3 h"
  'app.tpl.ago': 'قبل {time}',
  'app.tpl.inUse': 'قيد الاستخدام',
  'app.tpl.justNow': 'الآن',
  // button that closes the dialog and keeps the edits
  'app.tpl.keepEditing': 'متابعة التعديل',
  'app.tpl.keptUntil': 'النسخة القديمة محفوظة حتى {date}',
  'app.tpl.limit': 'لديك {max} قالبًا، وهو الحد الأقصى المسموح به. احذف أولًا قالبًا لم تعد تستخدمه.',
  'app.tpl.loadedLatest': 'حُمّلت أحدث نسخة من «{name}».',
  'app.tpl.nameLabel': 'اسم القالب',
  'app.tpl.nameLength': 'أدخل اسمًا من 1 إلى {max} حرفًا.',
  'app.tpl.nameTaken': 'لديك قالب بهذا الاسم بالفعل. اختر اسمًا آخر.',
  'app.tpl.newIntro': 'اطبع طباعة تجريبية على ورق عادي قبل استخدامه على شيك حقيقي.',
  'app.tpl.newTitle': 'قالب جديد من التخطيط القياسي',
  'app.tpl.notSaved': 'لم تُحفظ تعديلاتك.',
  'app.tpl.notSavedList': 'لم تُحفظ تعديلاتك ({changes}).',
  'app.tpl.nothingToRevert': 'النسخة القديمة لم تعد محفوظة، لذا لا يوجد ما يمكن التراجع إليه.',
  // {date} as "7 Dec"
  'app.tpl.onDay': 'في {date}',
  'app.tpl.otherDevice': 'حُفظ «{name}» على جهاز آخر {when}.',
  'app.tpl.photoAccount': 'صورة في حسابك',
  'app.tpl.photoDevice': 'صورة على هذا الجهاز',
  'app.tpl.printTest': 'طباعة صفحة تجريبية',
  // text in quotation marks
  'app.tpl.quoted': '«{text}»',
  'app.tpl.recently': 'مؤخرًا',
  'app.tpl.reloadTheirs': 'إعادة تحميل نسخته',
  'app.tpl.rename': 'إعادة تسمية',
  'app.tpl.renameTitle': 'إعادة تسمية القالب',
  'app.tpl.renamed': 'أُعيدت التسمية إلى «{name}».',
  'app.tpl.revert': 'التراجع عن تغيير المسؤول',
  'app.tpl.revertConflict': 'حُفظ هذا القالب في علامة تبويب أو نافذة أخرى. أعد تحميل الصفحة لرؤية تلك النسخة، ثم تراجع مرة أخرى إن كنت لا تزال ترغب في ذلك.',
  'app.tpl.revertText': 'يُزال تغيير المسؤول وتُستعاد النسخة السابقة له.',
  'app.tpl.revertTitle': 'العودة إلى نسختك من «{name}»؟',
  'app.tpl.reverted': 'عادت نسختك من «{name}».',
  'app.tpl.saveCopy': 'حفظ نسخة',
  'app.tpl.saveCopyButton': 'حفظ كنسخة…',
  'app.tpl.saveCopyIntro': 'تُحفظ المواضع الحالية كقالب جديد، ويبقى «{name}» كما كان.',
  'app.tpl.saveCopyTitle': 'حفظ كنسخة',
  'app.tpl.saveMineCopy': 'حفظ تعديلاتي كنسخة منفصلة',
  'app.tpl.saveNewButton': 'حفظ كقالب جديد…',
  'app.tpl.saveNewIntro': 'تُحفظ المواضع الحالية كقالب جديد.',
  'app.tpl.saveNewTitle': 'حفظ كقالب جديد',
  'app.tpl.saveOffline': 'حفظ (دون اتصال)',
  'app.tpl.saveTo': 'حفظ في «{name}»',
  'app.tpl.saved': 'حُفظ «{name}».',
  // {when} as "2 min ago"
  'app.tpl.savedAgo': 'حُفظ {when}',
  'app.tpl.savedAs': 'حُفظ باسم «{name}». وهو الآن القالب المستخدم.',
  'app.tpl.savedOn': 'حُفظ في {date}',
  'app.tpl.standardNote': 'تستخدم الطباعة التخطيط القياسي حتى يكتمل تحميلها. اطبع طباعة تجريبية على ورق عادي أولًا.',
  'app.tpl.stillHere': 'لم يُحفظ. تعديلاتك باقية ومحفوظة على هذا الجهاز.',
  'app.tpl.unsaved': 'تعديلات غير محفوظة – محفوظة على هذا الجهاز حتى تحفظها',
  'app.tpl.use': 'استخدام',
  'app.tpl.yours': 'قوالبك',

  // --- Admin support mode ---
  // heading over the permissions, {name} is the user's first name
  'admin.support.allows': 'يسمح {name} بما يلي',
  // screen reader name, {field} is the row label
  'admin.support.aria.pt': '{field}، حجم النص بالنقاط، فارغ للتلقائي',
  // screen reader name, {field} is the row label
  'admin.support.aria.x': '{field}، أفقيًا X بالمليمتر',
  // screen reader name, {field} is the row label
  'admin.support.aria.y': '{field}، رأسيًا Y بالمليمتر',
  'admin.support.backToUsers': 'العودة إلى المستخدمين',
  // {email} is the user's address
  'admin.support.banner': 'وضع الدعم: تعديل قوالب {email} – يُسجَّل كل إجراء ويُبلَّغ المستخدم',
  // {changes} lists the edits
  'admin.support.changed': 'التغييرات: {changes}',
  'admin.support.colPt': 'الحجم (نقطة)',
  'admin.support.colText': 'النص',
  'admin.support.colX': 'أفقيًا X (مم)',
  'admin.support.colXShort': 'X مم',
  'admin.support.colY': 'رأسيًا Y (مم)',
  'admin.support.colYShort': 'Y مم',
  'admin.support.confirmOverwrite': 'أدرك أن نسخته الحالية ستُستبدل',
  'admin.support.discard': 'تجاهل التغييرات',
  'admin.support.discardText': 'تغييراتك على «{name}» غير محفوظة.',
  'admin.support.discardTitle': 'تجاهل تغييراتك؟',
  'admin.support.emptyText': 'لا توجد قوالب مستخدم مفتوحة. افتحها من صفحة المستخدمين عبر «فتح القوالب».',
  'admin.support.exit': 'الخروج من وضع الدعم',
  'admin.support.howToSave': 'طريقة الحفظ',
  // {name} is the user's name or email
  'admin.support.listTitle': 'قوالب {name}',
  'admin.support.modeNew': 'الحفظ كنسخة جديدة (مستحسن)',
  'admin.support.modeOver': 'الكتابة فوق هذا القالب',
  'admin.support.newHint': 'يُنشئ «{name}». يبقى القالب الأصلي دون تغيير.',
  'admin.support.noChanges': 'لا توجد تغييرات بعد.',
  'admin.support.noPhoto': 'لا توجد صورة محفوظة في الحساب لهذا القالب. تُعرض صورة الشيك القياسية مع نص تجريبي فقط.',
  'admin.support.noTemplates': 'لا يملك هذا المستخدم أي قوالب بعد.',
  'admin.support.noteLabel': 'ملاحظة للمستخدم (تظهر على الشارة وفي الرسالة)',
  'admin.support.nudgeX': 'تحريك كل النص يمينًا (مم، القيمة السالبة = يسارًا)',
  'admin.support.nudgeY': 'تحريك كل النص لأسفل (مم، القيمة السالبة = لأعلى)',
  'admin.support.off': 'متوقف',
  'admin.support.on': 'مفعّل',
  'admin.support.openAgain': 'فتح قوالبه',
  'admin.support.overHint': 'تُحفظ النسخة القديمة 30 يومًا، ويمكنه التراجع.',
  'admin.support.overwrite': 'الكتابة فوق القالب',
  'admin.support.overwritten': 'تمت الكتابة فوق القالب: {name}. يُبلَّغ المستخدم بالبريد الإلكتروني عن أول تغيير في جلسة الدعم هذه.',
  'admin.support.ownPhoto': 'تُعرض صورة الشيك الخاصة بالمستخدم مع نص تجريبي. لا تُطبع أبدًا.',
  'admin.support.permEdit': 'تعديل المواضع/الأحجام',
  'admin.support.permPhoto': 'عرض/استبدال الصورة',
  'admin.support.permsLabel': 'ما يسمح به المستخدم',
  'admin.support.photoNotAllowed': 'لم يسمح المستخدم بالوصول إلى الصورة. تُعرض صورة الشيك القياسية مع نص تجريبي فقط.',
  'admin.support.photoReplaced': 'استُبدلت الصورة. يُبلَّغ المستخدم بذلك في قائمة نشاطه.',
  'admin.support.photoShrink': 'تُصغَّر في هذا المتصفح إلى صورة JPEG لا يتجاوز حجمها 400 KB قبل إرسالها.',
  'admin.support.posHelp': 'المسافة بالمليمتر من الحافة اليسرى / الحافة العليا للشيك إلى بداية النص وخط أساسه. اترك الحجم فارغًا ليكون تلقائيًا.',
  'admin.support.posTitle': 'مواضع النص – «{name}»',
  'admin.support.previewLabel': 'معاينة القالب على صورة الشيك مع نص تجريبي',
  'admin.support.ptRange': 'يجب أن يكون حجم النص بين {min} و{max} نقطة، أو فارغًا ليكون تلقائيًا.',
  'admin.support.readOnly': 'لا يسمح {name} للمسؤول بتعديل المواضع والأحجام، لذا هذا العرض للقراءة فقط.',
  'admin.support.reload': 'إعادة تحميل القالب',
  'admin.support.replacePhoto': 'استبدال الصورة',
  'admin.support.replacePhotoPick': 'استبدال الصورة…',
  'admin.support.replaceText': 'تُستبدل الصورة المحفوظة في حسابه للقالب «{name}». لا يمكن التراجع عن ذلك. سيُبلَّغ المستخدم.',
  'admin.support.replaceTitle': 'استبدال صورة الشيك الخاصة به؟',
  'admin.support.sameShort': '= السطر 1',
  'admin.support.saveNew': 'حفظ كنسخة جديدة',
  'admin.support.saveTitle': 'الحفظ في حساب {name}',
  'admin.support.savedNew': 'حُفظ كنسخة جديدة: {name}. يُبلَّغ المستخدم بالبريد الإلكتروني عن أول تغيير في جلسة الدعم هذه.',
  'admin.support.savingOff': 'الحفظ متوقف',
  'admin.support.sending': 'جارٍ تصغير الصورة وإرسالها…',
  'admin.support.stillOn': 'وضع الدعم لا يزال مفعّلًا',
  'admin.support.stillOnText': 'كنت تساعد {email}. افتح قوالبه مرة أخرى أو اخرج من وضع الدعم.',
  'admin.support.title': 'وضع الدعم',
  'admin.support.turnOn': 'يمكنه تفعيل ذلك من ملفه الشخصي.',

  // --- Admin profile ---
  'admin.profile.addPhoneTitle': 'إضافة الهاتف الجديد',
  'admin.profile.authTitle': 'تطبيق المصادقة',
  'admin.profile.changePassword': 'تغيير كلمة المرور',
  'admin.profile.codesLabel': 'رموز الاسترداد:',
  // {n} codes left of {total}
  'admin.profile.codesLeft': 'يتبقى {n} من {total}',
  'admin.profile.codesNotSaved': 'أُغلقت رموز الاسترداد الجديدة قبل حفظها. أنشئ رموزًا جديدة مرة أخرى واحفظها في مكان آمن؛ الرموز القديمة لم تعد صالحة.',
  'admin.profile.codesNote': 'الرموز الجديدة تحل محل جميع الرموز القديمة. يتطلب ذلك رمزًا من تطبيق المصادقة.',
  'admin.profile.codesReady': 'رموز الاسترداد الجديدة جاهزة. الرموز القديمة لم تعد صالحة.',
  'admin.profile.confirmPhone': 'تأكيد الهاتف الجديد',
  'admin.profile.confirmWithCode': 'التأكيد برمز من Microsoft Authenticator',
  'admin.profile.connected': 'Microsoft Authenticator متصل',
  'admin.profile.currentPassword': 'كلمة المرور الحالية',
  'admin.profile.email': 'البريد الإلكتروني للمسؤول',
  'admin.profile.emailHint': 'مضبوط في إعدادات Vercel؛ غيّره من هناك.',
  'admin.profile.generate': 'إنشاء رموز جديدة',
  'admin.profile.logoutAll': 'تسجيل الخروج من كل مكان',
  'admin.profile.logoutAllNote': 'يُسجّل الخروج من كل الأجهزة، بما فيها هذا الجهاز.',
  'admin.profile.logoutAllText': 'يُسجّل الخروج من كل جلسات المسؤول، بما فيها هذه الجلسة. ستحتاج إلى كلمة المرور ورمز من تطبيق المصادقة لتسجيل الدخول مرة أخرى.',
  'admin.profile.logoutAllTitle': 'تسجيل الخروج من كل مكان؟',
  'admin.profile.newCodesTitle': 'رموز الاسترداد الجديدة',
  'admin.profile.newEntryCode': 'الرمز المكوّن من 6 أرقام من الإدخال الجديد',
  'admin.profile.newPhone': '(الهاتف الجديد)',
  'admin.profile.notReplaced': 'لم يُستبدل تطبيق المصادقة.',
  'admin.profile.nothingChanged': 'لم يتغير شيء. تطبيق المصادقة الحالي لا يزال يعمل.',
  'admin.profile.oneCodeUsed': 'استُخدم رمز استرداد واحد.',
  'admin.profile.passwordChanged': 'تم تغيير كلمة المرور. سُجّل الخروج من جلسات المسؤول الأخرى.',
  'admin.profile.qrLabel': 'رمز QR لإضافة حساب مسؤول fillmycheque إلى Microsoft Authenticator على الهاتف الجديد',
  'admin.profile.recoveryCode': 'رمز الاسترداد',
  'admin.profile.regenText': 'الرموز الجديدة تحل محل جميع الرموز القديمة، وتتوقف الرموز القديمة عن العمل فورًا. أدخل الرمز الحالي من Microsoft Authenticator للمتابعة.',
  'admin.profile.regenTitle': 'إنشاء رموز استرداد جديدة',
  'admin.profile.replaceButton': 'استبدال…',
  'admin.profile.replaceNote': 'يتطلب رمز تطبيق المصادقة الحالي أو رمز استرداد.',
  'admin.profile.replaceText': 'استخدم هذا عند الانتقال إلى هاتف جديد. أكّد هويتك أولًا بالرمز الحالي من Microsoft Authenticator، أو برمز استرداد واحد إذا لم يعد الهاتف القديم متاحًا.',
  'admin.profile.replaceTitle': 'استبدال تطبيق المصادقة',
  'admin.profile.replaced': 'تم ربط تطبيق المصادقة الجديد. سُجّل الخروج من جلسات المسؤول الأخرى. احذف الإدخال القديم “fillmycheque · admin” من الهاتف القديم.',
  // screen reader only, after the code count
  'admin.profile.runningLow': '(أوشكت على النفاد)',
  'admin.profile.samePassword': 'اختر كلمة مرور جديدة مختلفة عن الحالية.',
  // {app} is the app name in bold
  'admin.profile.scan1': 'افتح {app} على الهاتف الجديد',
  'admin.profile.scanLead': 'ثم أدخل الرمز المكوّن من 6 أرقام الذي يعرضه الإدخال الجديد.',
  // {date} is a short date
  'admin.profile.setUp': 'أُعدّ في {date}',
  'admin.profile.signins': 'عمليات تسجيل الدخول الأخيرة',
  'admin.profile.timedOut': 'انتهت مهلة هذه الخطوة. ابدأ الاستبدال من جديد؛ تطبيق المصادقة الحالي لا يزال يعمل.',
  'admin.profile.title': 'الملف الشخصي',
  'admin.profile.useCode': 'استخدام رمز تطبيق المصادقة بدلًا من ذلك',
  'admin.profile.useRecovery': 'لم يعد الهاتف القديم متاحًا؟ استخدم رمز استرداد بدلًا من ذلك',
  'admin.profile.usesUp': 'يُستهلك رمز الاسترداد هذا.',

  // --- Admin analytics ---
  'admin.an.allActive': 'سجّل جميع المستخدمين النشطين الدخول خلال آخر {days} يومًا.',
  'admin.an.c.active': 'المستخدمون النشطون',
  'admin.an.c.activeSum': 'المستخدمون الذين سجّلوا الدخول أو استخدموا التطبيق: {today} اليوم، و{last7} خلال آخر 7 أيام، و{last30} خلال آخر 30 يومًا.',
  'admin.an.c.emails': 'الرسائل المرسلة',
  'admin.an.c.emailsNote': 'الحد يومي ({limit})؛ اختر «الأيام» لمقارنة كل يوم به.',
  'admin.an.c.emailsSum': 'عدد الرسائل التي أرسلها التطبيق في هذه الفترة: {count}.',
  'admin.an.c.emailsSumPeak': 'عدد الرسائل التي أرسلها التطبيق في هذه الفترة: {count}، وأعلاها في {day} ({peak}).',
  'admin.an.c.funnel': 'طلبات الوصول والحسابات',
  'admin.an.c.funnelSum': 'في هذه الفترة: طلبات الوصول {requests}، الموافقات {approved}، الدعوات {invited}، المرفوضة {rejected}، الحسابات المحذوفة {removed}.',
  'admin.an.c.hist': 'القوالب لكل مستخدم',
  'admin.an.c.histSum': 'عدد المستخدمين النشطين حسب عدد القوالب لديهم.',
  'admin.an.c.newUsers': 'المستخدمون الجدد بمرور الوقت',
  'admin.an.c.newUsersSum': 'في هذه الفترة: الحسابات الجديدة (بالموافقة أو الدعوة) {accounts}، الطلبات {requests}.',
  'admin.an.c.pace': 'عمليات الكتابة في التخزين هذا الشهر',
  'admin.an.c.paceHint': 'أشر إلى يوم، أو انتقل إلى المخطط واستخدم مفاتيح الأسهم، لقراءة قيمه.',
  'admin.an.c.paceSum': 'بلغ مجموع عمليات الكتابة حتى الآن {count}، والمتوقع {projected} بنهاية الشهر، مقابل حد مجاني قدره {limit}.',
  'admin.an.c.prints': 'عمليات الطباعة بمرور الوقت',
  'admin.an.c.printsNote': 'تُحتسب عمليات طباعتك الخاصة (من «شيكاتي») بمعزل عن المستخدمين وتُعرض كجزء منفصل.',
  'admin.an.c.printsSum': 'عمليات الطباعة من المستخدمين خلال {range}: {count}، منها طباعة تجريبية بنسبة {pct}.',
  'admin.an.c.printsSumMine': 'عمليات الطباعة من المستخدمين خلال {range}: {count}، منها طباعة تجريبية بنسبة {pct}؛ وتُعرض عمليات طباعتك بشكل منفصل.',
  'admin.an.c.reads': 'عمليات القراءة من التخزين شهريًا',
  'admin.an.c.readsSum': '{count} عملية قراءة حتى الآن هذا الشهر من أصل {limit} مجانية شهريًا.',
  'admin.an.c.signins': 'عمليات تسجيل الدخول',
  'admin.an.c.signinsNote': 'تشمل المحاولات الفاشلة كلمات المرور والرموز الخاطئة، بما في ذلك محاولات لعناوين بريد غير معروفة.',
  'admin.an.c.signinsSum': '{ok} عملية تسجيل دخول ناجحة و{failed} محاولة فاشلة ({pct})، مع {locks} حالة إيقاف مؤقت أو قفل.',
  'admin.an.c.writes': 'عمليات الكتابة في التخزين شهريًا',
  'admin.an.c.writesSum': '{count} عملية كتابة حتى الآن هذا الشهر من أصل {limit} مجانية شهريًا؛ ويتوقف حفظ القوالب عند {pause}.',
  'admin.an.col.email': 'البريد الإلكتروني',
  'admin.an.col.lastPrint': 'آخر طباعة',
  'admin.an.col.lastSignin': 'آخر تسجيل دخول',
  'admin.an.col.name': 'الاسم',
  'admin.an.col.real': 'فعلية',
  'admin.an.col.share': 'نسبة التجريبية',
  'admin.an.col.templates': 'القوالب',
  'admin.an.col.test': 'تجريبية',
  'admin.an.col.users': 'المستخدمون',
  'admin.an.day': 'اليوم',
  'admin.an.daysAgo#zero': 'قبل {count} يوم',
  'admin.an.daysAgo#one': 'قبل يوم واحد',
  'admin.an.daysAgo#two': 'قبل يومين',
  'admin.an.daysAgo#few': 'قبل {count} أيام',
  'admin.an.daysAgo#many': 'قبل {count} يومًا',
  'admin.an.daysAgo#other': 'قبل {count} يوم',
  'admin.an.hist.more': '{count} قوالب أو أكثر',
  // a range such as "3–5"
  'admin.an.hist.range': '{range} قوالب',
  'admin.an.hist.templates#zero': '{count} قالب',
  'admin.an.hist.templates#one': 'قالب واحد',
  'admin.an.hist.templates#two': 'قالبان',
  'admin.an.hist.templates#few': '{count} قوالب',
  'admin.an.hist.templates#many': '{count} قالبًا',
  'admin.an.hist.templates#other': '{count} قالب',
  'admin.an.i.emailsPeak': 'بلغت الرسائل ذروتها عند {count} في {day} (الحد {limit}).',
  'admin.an.i.emailsPeakClose': 'بلغت الرسائل ذروتها عند {count} في {day} (الحد {limit})، قريبًا من الحد اليومي.',
  'admin.an.i.emailsPeakPerDay': 'بلغت الرسائل ذروتها عند {count} في {day} (الحد {limit} يوميًا).',
  'admin.an.i.failed': 'فشلت {pct}% من محاولات تسجيل الدخول.',
  'admin.an.i.failedLocks': 'فشلت {pct}% من محاولات تسجيل الدخول ({locks} حالة إيقاف مؤقت أو قفل).',
  'admin.an.i.idle#zero': 'لا يوجد مستخدمون لم يسجّلوا الدخول منذ {days} يومًا أو أكثر.',
  'admin.an.i.idle#one': 'مستخدم واحد لم يسجّل الدخول منذ {days} يومًا أو أكثر.',
  'admin.an.i.idle#two': 'مستخدمان لم يسجّلا الدخول منذ {days} يومًا أو أكثر.',
  'admin.an.i.idle#few': '{count} مستخدمين لم يسجّلوا الدخول منذ {days} يومًا أو أكثر.',
  'admin.an.i.idle#many': '{count} مستخدمًا لم يسجّلوا الدخول منذ {days} يومًا أو أكثر.',
  'admin.an.i.idle#other': '{count} مستخدم لم يسجّلوا الدخول منذ {days} يومًا أو أكثر.',
  'admin.an.i.neverSignedIn#zero': 'لا يوجد مستخدمون موافَق عليهم لم يسجّلوا الدخول قط.',
  'admin.an.i.neverSignedIn#one': 'مستخدم واحد موافَق عليه لم يسجّل الدخول قط.',
  'admin.an.i.neverSignedIn#two': 'مستخدمان موافَق عليهما لم يسجّلا الدخول قط.',
  'admin.an.i.neverSignedIn#few': '{count} مستخدمين موافَق عليهم لم يسجّلوا الدخول قط.',
  'admin.an.i.neverSignedIn#many': '{count} مستخدمًا موافَقًا عليهم لم يسجّلوا الدخول قط.',
  'admin.an.i.neverSignedIn#other': '{count} مستخدم موافَق عليهم لم يسجّلوا الدخول قط.',
  'admin.an.i.noPrints': 'لم تُحتسب أي عملية طباعة في هذه الفترة.',
  'admin.an.i.noTemplate#zero': 'لا يوجد مستخدمون نشطون بلا قالب.',
  'admin.an.i.noTemplate#one': 'مستخدم نشط واحد ليس لديه قالب بعد.',
  'admin.an.i.noTemplate#two': 'مستخدمان نشطان ليس لديهما قالب بعد.',
  'admin.an.i.noTemplate#few': '{count} مستخدمين نشطين ليس لديهم قالب بعد.',
  'admin.an.i.noTemplate#many': '{count} مستخدمًا نشطًا ليس لديهم قالب بعد.',
  'admin.an.i.noTemplate#other': '{count} مستخدم نشط ليس لديهم قالب بعد.',
  'admin.an.i.oneUser': 'نفّذ مستخدم واحد {pct}% من عمليات الطباعة في الأشهر المعروضة ({name}).',
  'admin.an.i.pending#zero': 'لا توجد طلبات وصول بانتظار قرار.',
  'admin.an.i.pending#one': 'طلب وصول واحد بانتظار قرار.',
  'admin.an.i.pending#two': 'طلبا وصول بانتظار قرار.',
  'admin.an.i.pending#few': '{count} طلبات وصول بانتظار قرار.',
  'admin.an.i.pending#many': '{count} طلب وصول بانتظار قرار.',
  'admin.an.i.pending#other': '{count} طلب وصول بانتظار قرار.',
  'admin.an.i.printsDown': 'انخفضت عمليات الطباعة بنسبة {pct}% مقارنةً بـ{period} ({count} حاليًا).',
  'admin.an.i.printsStarted': 'بدأت عمليات الطباعة: {count} في هذه الفترة، ولا شيء في {period}.',
  'admin.an.i.printsUp': 'ارتفعت عمليات الطباعة بنسبة {pct}% مقارنةً بـ{period} ({count} حاليًا).',
  'admin.an.i.reads': 'عمليات القراءة من التخزين في طريقها إلى {count} من أصل {limit} هذا الشهر.',
  'admin.an.i.testShare': 'تمثل الطباعة التجريبية {pct}% من جميع عمليات الطباعة.',
  'admin.an.i.testShareHigh': 'تمثل الطباعة التجريبية {pct}% من جميع عمليات الطباعة؛ قد يحتاج المستخدمون إلى مساعدة في المعايرة.',
  'admin.an.i.writes': 'عمليات الكتابة في التخزين في طريقها إلى {count} من أصل {limit} هذا الشهر ({pct}%).',
  'admin.an.i.writesPause': 'عمليات الكتابة في التخزين في طريقها إلى {count} من أصل {limit} هذا الشهر؛ ويتوقف حفظ القوالب عند {pause}% ({pct}%).',
  'admin.an.inactiveTitle': 'المستخدمون غير النشطين',
  'admin.an.includeMine': 'تضمين عمليات طباعتي',
  'admin.an.insights': 'ملاحظات',
  'admin.an.lead': 'كيفية استخدام الخدمة: الطباعة والمستخدمون وتسجيل الدخول والبريد والتخزين. أعداد فقط؛ لا يُخزَّن أي شيء يُكتب على الشيك أبدًا. تُحتسب الطباعة عند اكتمال نافذة الطباعة المفتوحة من «طباعة» أو «طباعة تجريبية» (لا تستطيع المتصفحات التمييز بين صفحة مطبوعة ونافذة أُلغيت).',
  'admin.an.loading': 'جارٍ تحميل التحليلات…',
  'admin.an.manage': 'إدارة الحسابات من صفحة المستخدمين',
  // month and year, e.g. "Dec 2026"
  'admin.an.month': '{month} {year}',
  'admin.an.monthHead': 'الشهر',
  'admin.an.neverSignedIn': 'لم يسجّل الدخول قط',
  'admin.an.noChange': 'دون تغيير',
  'admin.an.noTop': 'لم تُحتسب أي عملية طباعة للمستخدمين الحاليين في الأشهر المعروضة.',
  'admin.an.nothing': 'لا يوجد ما يلفت الانتباه بعد.',
  // a percentage
  'admin.an.pct': '{n}%',
  'admin.an.period': 'الفترة',
  // the period compared with
  'admin.an.prev.days': 'الثلاثين يومًا السابقة',
  'admin.an.prev.weeks': 'الأسابيع الاثني عشر السابقة',
  'admin.an.range.all': 'كامل المدة',
  'admin.an.range.days': 'آخر 30 يومًا',
  'admin.an.range.months': 'آخر 12 شهرًا',
  'admin.an.range.weeks': 'آخر 12 أسبوعًا',
  'admin.an.rangeIn.all': 'كامل المدة',
  // inside a sentence: "12 prints by users in the last 30 days"
  'admin.an.rangeIn.days': 'آخر 30 يومًا',
  'admin.an.rangeIn.months': 'آخر 12 شهرًا',
  'admin.an.rangeIn.weeks': 'آخر 12 أسبوعًا',
  'admin.an.refresh': 'تحديث',
  'admin.an.s.active': 'المستخدمون النشطون',
  'admin.an.s.activeMonth': 'المستخدمون النشطون في الشهر',
  'admin.an.s.activeWeek': 'المستخدمون النشطون (أكثر الأيام نشاطًا)',
  'admin.an.s.approved': 'تمت الموافقة',
  'admin.an.s.dailyLimit': 'الحد اليومي',
  'admin.an.s.deleted': 'حذفها أصحابها',
  'admin.an.s.failed': 'فاشلة',
  'admin.an.s.freeLimit': 'الحد المجاني',
  'admin.an.s.invited': 'بالدعوة',
  'admin.an.s.locked': 'إيقاف مؤقت أو قفل',
  'admin.an.s.myPrints': 'عمليات طباعتي',
  'admin.an.s.newAccounts': 'حسابات جديدة',
  'admin.an.s.onPace': 'المتوقع',
  'admin.an.s.pausesAt': 'يتوقف الحفظ عند',
  'admin.an.s.reads': 'عمليات القراءة',
  'admin.an.s.realPrints': 'طباعة فعلية',
  'admin.an.s.rejected': 'مرفوضة',
  'admin.an.s.removed': 'حذفتها أنت',
  'admin.an.s.requests': 'طلبات الوصول',
  'admin.an.s.reserve': 'محجوز لرموز تسجيل الدخول بدءًا من',
  'admin.an.s.successful': 'ناجحة',
  'admin.an.s.testPrints': 'طباعة تجريبية',
  'admin.an.s.writes': 'عمليات الكتابة',
  'admin.an.s.writesSoFar': 'عمليات الكتابة حتى الآن',
  'admin.an.seg.all': 'الكل',
  'admin.an.seg.days': 'الأيام',
  'admin.an.seg.months': 'الأشهر',
  'admin.an.seg.weeks': 'الأسابيع',
  'admin.an.since': 'البيانات منذ {month} · {range} · تقريبية · آخر تحديث {time}. الأيام بتوقيت UTC.',
  'admin.an.tile.activeSub': '{count} خلال آخر 30 يومًا',
  'admin.an.tile.activeToday': 'المستخدمون النشطون اليوم',
  'admin.an.tile.emails': 'رسائل البريد اليوم',
  'admin.an.tile.emailsSub': 'الحد اليومي لحساب البريد؛ تُحجز آخر {count} رسالة لرموز تسجيل الدخول',
  'admin.an.tile.inactive': 'المستخدمون غير النشطين',
  'admin.an.tile.inactiveSub': 'لم يسجّلوا الدخول منذ {days} يومًا أو أكثر، أو لم يسجّلوا قط',
  'admin.an.tile.newUsers': 'المستخدمون الجدد',
  'admin.an.tile.newUsersSub': '{approved} بالموافقة · {invited} بالدعوة',
  'admin.an.tile.pace': 'المتوقع {count} (تقريبًا)',
  'admin.an.tile.prints': 'عمليات الطباعة',
  'admin.an.tile.printsSub': '{real} فعلية · {test} تجريبية',
  'admin.an.tile.reads': 'عمليات القراءة من التخزين هذا الشهر',
  'admin.an.tile.waiting': 'الطلبات قيد الانتظار',
  'admin.an.tile.waitingSub': '{count} حساب نشط',
  'admin.an.tile.writes': 'عمليات الكتابة في التخزين هذا الشهر',
  'admin.an.title': 'التحليلات',
  'admin.an.topRemoved': 'الحسابات المحذوفة: {real} طباعة فعلية و{test} طباعة تجريبية، محتسبة في الإجماليات دون أسماء.',
  // {month} as "Dec 2026"
  'admin.an.topSince': 'منذ {month}.',
  'admin.an.topTitle': 'أكثر المستخدمين طباعةً',
  'admin.an.unknown': 'غير معروف',
  'admin.an.upFromZero': 'ارتفاع من 0',
  // a change and the period compared with, e.g. "+25% vs the 30 days before"
  'admin.an.vs': '{change} مقارنةً بـ{period}',
  'admin.an.week': 'الأسبوع',
  // week commencing, e.g. "w/c 30 Nov"
  'admin.an.weekOf': 'أسبوع {day}',

  // --- Admin charts ---
  'admin.chart.count': 'العدد',
  'admin.chart.empty': 'لم يُحتسب شيء في هذه الفترة بعد.',
  'admin.chart.hint': 'أشر إلى عمود، أو انتقل إلى المخطط واستخدم مفاتيح الأسهم، لقراءة قيمه.',
  'admin.chart.legend': 'مفتاح الرسم',
  'admin.chart.period': 'الفترة',
  // screen reader name of a chart, {title} is its title
  'admin.chart.plotLabel': '{title}. تقرأ مفاتيح الأسهم القيم؛ ويتضمن الجدول أدناه جميع الأرقام.',
  // what a screen reader calls the chart element
  'admin.chart.role': 'مخطط',
  'admin.chart.showTable': 'العرض كجدول',
  'admin.chart.step': 'الخطوة',
  'admin.chart.total': 'الإجمالي {n}',

  // --- Main app: banners ---
  'app.banner.offline': 'أنت غير متصل بالإنترنت. تعمل الطباعة بالقالب المفتوح حاليًا، وينتظر الحفظ حتى تعود متصلًا.',
  'app.banner.offlineNoTemplate': 'أنت غير متصل بالإنترنت. لا يمكن تحميل قوالبك بعد، لذا تستخدم الطباعة التخطيط القياسي. اطبع طباعة تجريبية على ورق عادي أولًا.',
  'app.banner.signInAgain': 'سجّل الدخول مرة أخرى',

  // --- Main app: printing ---
  'app.main.applyWords': 'انقر ✓ في مربع المبلغ كتابةً لتطبيق تعديلك أولًا (أو ألغِ تحديد «تعديل المبلغ كتابةً»).',
  'app.main.backToPrinting': 'العودة إلى الطباعة',
  'app.main.badAmount': 'أدخل مبلغًا صالحًا، مثل 1500 أو 1500.50',
  // {fields} lists what is missing
  'app.main.fillIn': 'يُرجى إدخال {fields} أولًا (أو إلغاء تحديده).',
  // between the missing items
  'app.main.listSep': '، ',
  'app.main.logoutOffline': 'أنت غير متصل بالإنترنت، لذا تعذّر تسجيل خروجك على الخادم. أُزيلت بيانات الشيك من هذا الجهاز. سجّل الخروج مرة أخرى عند عودة الاتصال.',
  'app.main.missingAmount': 'مبلغ صالح',
  'app.main.missingDate': 'التاريخ',
  'app.main.missingPayee': 'اسم المستفيد',
  'app.main.nothingTicked': 'لم يُحدَّد أي شيء للطباعة. حدّد واحدًا على الأقل من التاريخ أو اسم المستفيد أو المبلغ.',
  'app.main.profileFailed': 'تعذّر فتح الملف الشخصي والإعدادات الآن. أعد تحميل الصفحة للمحاولة مرة أخرى.',
  // {words} and {figures} are the amount as it prints
  'app.main.words': 'كتابةً: {words} ·  بالأرقام: {figures}',
  'app.main.wordsEdited': 'كتابةً (معدّل): {words} ·  بالأرقام: {figures}',
  'app.main.wordsEmpty': 'سيظهر المبلغ كتابةً هنا.',

  // --- Main app: profile ---
  'app.act.aTemplate': 'قالبًا',
  // {name} is the quoted template name
  'app.act.added': 'أضاف القالب {name}',
  'app.act.changed': 'عدّل {name}',
  // {changes} lists the position changes
  'app.act.changedWith': 'عدّل {name} ({changes})',
  'app.act.empty': 'لا شيء بعد. عندما يفتح المسؤول قوالبك أو يعدّلها، يظهر ذلك هنا.',
  'app.act.ended': 'أنهى المساعدة في قوالبك',
  // unread badge, {n} items
  'app.act.new': '{n} جديد',
  'app.act.newBadge': 'جديد',
  // {note} is the admin's note
  'app.act.note': 'ملاحظة: «{note}»',
  'app.act.other': 'إجراء من المسؤول على حسابك',
  'app.act.replacedPhoto': 'استبدل صورة الشيك للقالب {name}',
  'app.act.revert': 'تراجع',
  'app.act.revertLabel': 'التراجع عن تغيير المسؤول في {name}',
  'app.act.reverted': 'تراجعت عن تغيير المسؤول في {name}',
  'app.act.started': 'فتح قوالبك لمساعدتك',
  'app.act.title': 'نشاط المسؤول على حسابي',
  'app.act.viewedPhoto': 'عرض صورة الشيك للقالب {name}',
  'app.act.viewedTemplate': 'عرض القالب {name}',
  'app.del.button': 'حذف حسابي وجميع البيانات…',
  'app.del.buttonShort': 'حذف حسابي…',
  'app.del.checkFields': 'اكتب {word} وكلمة المرور، ثم حاول مرة أخرى.',
  'app.del.note': 'يحذف القوالب والصور المخزنة وبيانات تسجيل الدخول. لا يمكن التراجع عنه.',
  'app.del.passwordNote': 'أدخل كلمة المرور الحالية لتأكيد هويتك.',
  'app.del.region': 'حذف الحساب',
  'app.del.submit': 'حذف كل شيء',
  'app.del.text': 'يحذف هذا قوالبك والصور المحفوظة في حسابك وبيانات تسجيل الدخول. وتُمسح أيضًا صورك ومسوداتك على هذا الجهاز؛ أما الحسابات الأخرى على هذا المتصفح فتحتفظ ببياناتها.',
  'app.del.title': 'حذف حسابك وجميع البيانات؟',
  // {word} is DELETE in bold
  'app.del.typeWord': 'اكتب {word} للتأكيد',
  // {word} is DELETE, which is typed as it is
  'app.del.wrongPassword': 'كلمة المرور غير صحيحة، لذا لم يُحذف شيء. المحاولات الخاطئة الكثيرة توقف حسابك مؤقتًا لمدة 15 دقيقة.',
  'app.perm.edit': 'يمكن للمسؤول تعديل مواضعي/أحجامي',
  'app.perm.editText': 'يتيح للمالك إصلاح قالب غير محاذٍ. كل تغيير يُميَّز بعلامة ويُرسل إليك بالبريد الإلكتروني ويمكن التراجع عنه.',
  'app.perm.photo': 'يمكن للمسؤول عرض/استبدال صورة الشيك الخاصة بي',
  'app.perm.photoText': 'تُظهر صورتك بيانات حسابك. عند إيقاف هذا الخيار، يستخدم المسؤول صورة الشيك القياسية.',
  'app.perm.title': 'ما يمكن للمسؤول فعله بحسابي',
  'app.profile.activityRow': 'نشاط المسؤول',
  'app.profile.email': 'البريد الإلكتروني (لتسجيل الدخول)',
  'app.profile.emailHint': 'لتغيير بريدك الإلكتروني، تواصل مع المسؤول.',
  'app.profile.emailHintShort': 'لتغييره، تواصل مع المسؤول.',
  'app.profile.emailShort': 'البريد الإلكتروني',
  'app.profile.langHint': 'تُستخدم لهذه الصفحات وللرسائل التي نرسلها إليك.',
  'app.profile.logoutAllText': 'يُسجّل الخروج من كل الأجهزة، بما فيها هذا الجهاز. ستحتاج إلى كلمة المرور ورمز يُرسل بالبريد الإلكتروني لتسجيل الدخول مرة أخرى.',
  'app.profile.more': 'مزيد من الإعدادات',
  'app.profile.title': 'الملف الشخصي والإعدادات',
  'app.pw.backToProfile': 'العودة إلى الملف الشخصي',
  'app.pw.blocked': 'لم يتغير شيء. حاول مرة أخرى لاحقًا.',
  'app.pw.changed': 'تم تغيير كلمة المرور. سُجّل الخروج من أجهزتك الأخرى وأرسلنا إليك تأكيدًا بالبريد الإلكتروني.',
  'app.pw.checkPasswords': 'تحقق من كلمات المرور وحاول مرة أخرى.',
  // {email} is the masked address
  'app.pw.codeLead': 'أدخل الرمز الذي أرسلناه إلى {email} لإكمال تغيير كلمة المرور.',
  'app.pw.confirmTitle': 'تغيير كلمة المرور · تأكيد',
  'app.pw.enterCurrent': 'أدخل كلمة المرور الحالية.',
  'app.pw.next': 'التالي: سنرسل إليك رمزًا بالبريد الإلكتروني للتأكيد.',
  'app.pw.noMatch': 'كلمتا المرور الجديدتان غير متطابقتين.',
  'app.pw.notChanged': 'لم تتغير كلمة المرور.',
  'app.pw.timedOut': 'انتهت مهلة هذه الخطوة. انقر «متابعة» للحصول على رمز جديد.',
  'app.pw.wrongCurrent': 'كلمة المرور الحالية غير صحيحة. المحاولات الخاطئة الكثيرة توقف حسابك مؤقتًا لمدة 15 دقيقة.',
  'app.pw.yourEmail': 'بريدك الإلكتروني',

  // --- Admin workspace ---
  'app.ws.back': 'العودة إلى لوحة المسؤول',
  'app.ws.endSoon': 'تنتهي جلسة المسؤول قريبًا (الحد 4 ساعات).',
  'app.ws.endWarn': 'تنتهي جلسة المسؤول بعد {time} (الحد 4 ساعات). اطبع أو احفظ ما تحتاجه الآن؛ ستحتاج إلى تسجيل الدخول مرة أخرى.',
  // {time} as "3 h 12 min"
  'app.ws.endsIn': 'تنتهي الجلسة بعد {time}',
  'app.ws.idleSoon': 'سيُسجَّل خروجك قريبًا لعدم وجود أي نشاط منذ مدة.',
  'app.ws.idleWarn': 'سيُسجَّل خروجك بعد {time} لعدم وجود أي نشاط منذ مدة.',
  'app.ws.note': 'قوالبك الخاصة، وليس حساب مستخدم.',
  'app.ws.region': 'مساحة عمل المسؤول',
  'app.ws.stay': 'البقاء متصلًا',
  'app.ws.title': 'شيكاتي (مساحة عمل المسؤول)',
  'app.ws.underMinute': 'أقل من دقيقة',
  'app.ws.wordmark': 'مساحة عمل مسؤول fillmycheque، طباعة شيك',

  // --- Page titles ---
  'title.workspace': 'شيكاتي · المسؤول · fillmycheque',

  // --- Main app: cheque photo ---
  'app.photo.addFirst': 'أضف صورة أولًا.',
  'app.photo.addFirstHint': 'أضف صورة أولًا. تبقى على هذا الجهاز ما لم تفعّل هذا الخيار.',
  'app.photo.chooseFirst': 'اختر قالبًا أو أنشئه أولًا.',
  'app.photo.copyDeleted': 'حُذفت النسخة الموجودة في حسابك. تبقى الصورة على هذا الجهاز.',
  'app.photo.deviceOnly': 'محفوظة على هذا الجهاز فقط',
  'app.photo.inAccount': 'محفوظة في حسابك (مشفّرة)',
  'app.photo.keepFailed': 'تعذّر على هذا المتصفح حفظ الصورة. تأكد من أنه ليس في وضع التصفح الخاص وحاول مرة أخرى.',
  // {state} is "saved on this device only" in bold
  'app.photo.nowDevice': 'الحالة: {state}. فعّل الخيار لرؤيتها على أجهزتك الأخرى.',
  'app.photo.nowKept': 'أصبحت الصورة محفوظة في حسابك (مشفّرة).',
  // {state} is "kept in your account (encrypted)" in bold
  'app.photo.nowOnline': 'الحالة: {state} وعلى هذا الجهاز. أوقف الخيار للاحتفاظ بها على هذا الجهاز فقط.',
  'app.photo.off': 'متوقف',
  'app.photo.on': 'مفعّل',
  'app.photo.readError': 'تعذّرت قراءة هذه الصورة. استخدم صورة JPG أو PNG؛ وسيُصغَّر حجمها إلى 400 KB.',
  'app.photo.readFailed': 'تعذّر على هذا المتصفح قراءة الصورة. اخترها مرة أخرى.',
  'app.photo.remove': 'إزالة الصورة',
  'app.photo.removeBoth': 'تُزال الصورة من هذا الجهاز ومن حسابك. لا تتأثر الطباعة.',
  'app.photo.removeDevice': 'تُزال الصورة من هذا الجهاز. لا تتأثر الطباعة.',
  'app.photo.removeFailed': 'تعذّر على هذا المتصفح إزالة الصورة. حاول مرة أخرى.',
  'app.photo.removeTitle': 'إزالة الصورة؟',
  'app.photo.removed': 'أُزيلت الصورة. تظهر صورة الشيك القياسية مرة أخرى.',
  // {kb} is the size in kilobytes
  'app.photo.savedBoth': 'حُفظت الصورة على هذا الجهاز وفي حسابك ({kb} KB).',
  'app.photo.savedDevice': 'حُفظت الصورة على هذا الجهاز ({kb} KB). إنها للإرشاد فقط ولا تُطبع أبدًا.',
  'app.photo.shrinking': 'جارٍ تصغير الصورة…',

  // --- Main app: page ---
  'app.bar.empty': 'ليس لديك قوالب بعد. ابدأ من تخطيط الشيك القياسي، واطبع طباعة تجريبية على ورق عادي، ثم احفظه.',
  'app.bar.label': 'القالب',
  'app.bar.loading': 'جارٍ تحميل قوالبك…',
  'app.bar.start': 'البدء من التخطيط القياسي',
  'app.form.amount': 'المبلغ (درهم)',
  // keep the example number in Western digits
  'app.form.amountHint': 'مثال: 1500.50',
  'app.form.applyWords': 'تطبيق هذه الصياغة',
  'app.form.date': 'التاريخ',
  'app.form.editWords': 'تعديل المبلغ كتابةً',
  'app.form.label': 'بيانات الشيك',
  'app.form.payee': 'اسم المستفيد',
  'app.form.payeeHint': 'الاسم تمامًا كما يجب أن يظهر',
  'app.form.printAmount': 'طباعة المبلغ',
  'app.form.printDate': 'طباعة التاريخ',
  'app.form.printPayee': 'طباعة اسم المستفيد',
  'app.form.privacy': 'يبقى التاريخ واسم المستفيد والمبلغ على هذا الجهاز. لا تُرسل إلى الخادم أبدًا، حتى عند حفظ قالب.',
  'app.form.privacyShort': 'لا تُرسل إلى الخادم أبدًا.',
  'app.form.wordsLabel': 'المبلغ كتابةً كما يجب أن يُطبع',
  'app.how.alone': 'وحده',
  // {lead} is "Before using a real cheque:" in bold, {test} is the button name "Test print"
  'app.how.before': '{lead} قصّ قطعة من الورق العادي بمقاس الشيك (195 × 95 مم)، وأدخلها بالطريقة نفسها وانقر {test}. ضعها فوق شيك مقابل الضوء. إن كان النص منحرفًا، فحرّكه من «مواضع النص» أو استخدم «هل تخرج الطباعة مزاحة؟» ثم اختبر مرة أخرى.',
  'app.how.beforeLead': 'قبل استخدام شيك حقيقي:',
  'app.how.colour': 'أبيض وأسود',
  'app.how.headers': 'متوقفة',
  'app.how.layout': 'عمودي',
  'app.how.margins': 'بلا',
  'app.how.scale': '100% / الافتراضي',
  // {alone} is the word "alone" in bold
  'app.how.step1': 'ضع الشيك {alone} في فتحة الورق بالطابعة (فتحة التغذية الخلفية أو اليدوية إن وُجدت)، بالاتجاه نفسه الذي استخدمته في الطباعة التجريبية، مع ضبط دليل الورق عليه.',
  // {print} is the button name "Print cheque"
  'app.how.step2': 'أدخل التاريخ واسم المستفيد والمبلغ، ثم انقر {print}.',
  // placeholders are the print settings in bold; {paper} is A4
  'app.how.step3': 'في نافذة الطباعة: اختر الطابعة، والمقياس {scale} (وليس «ملاءمة للصفحة»)، والهوامش {margins}، والرؤوس والتذييلات {headers}، و{colour}. حجم الورق {paper}، والاتجاه {layout}.',
  'app.how.step4': 'راجع الشيك المطبوع، ثم وقّعه بخط اليد. إذا كان أي شيء غير محاذٍ، فأتلف ذلك الشيك واستخدم شيكًا جديدًا. لا تصحّحه.',
  'app.how.title': 'طريقة الطباعة',
  'app.list.new': '+ جديد من التخطيط القياسي',
  'app.menu.label': 'القائمة',
  'app.menu.logout': 'تسجيل الخروج',
  'app.menu.open': 'القائمة ▾',
  'app.menu.print': 'طباعة شيك',
  'app.menu.profile': 'الملف الشخصي والإعدادات',
  'app.menu.templates': 'قوالبي',
  'app.phoneNote': 'الطباعة من الهاتف: اختبر على ورق عادي أولًا.',
  'app.photo.cleaned': 'تُصغَّر وتُنظَّف في متصفحك (تُزال بيانات الموقع GPS والكاميرا المخفية) قبل تخزينها. إنها للإرشاد على الشاشة فقط ولا تُطبع أبدًا.',
  'app.photo.keep': 'احفظ هذه الصورة في حسابي (مشفّرة)',
  'app.photo.take': '📷 التقاط صورة أو رفعها',
  'app.photo.tip': 'تلميح: موّه رقم الحساب ورقم IBAN قبل الرفع. المهم هو التخطيط فقط.',
  'app.photo.title': 'صورة الشيك لهذا القالب',
  'app.photo.upload': '⬆ رفع صورة الشيك',
  'app.pos.chips': 'اختر النص المراد تحريكه',
  'app.pos.colPt': 'حجم النص',
  'app.pos.colX': 'أفقيًا (X)',
  'app.pos.colY': 'رأسيًا (Y)',
  'app.pos.help': 'المسافة بالمليمتر من الحافة اليسرى / الحافة العليا للشيك إلى بداية النص وخط أساسه؛ 1 سم = 10 مم. حجم النص بالنقاط: يعرض المربع الحجم المستخدم؛ اكتب رقمًا لتثبيته، أو امسح المربع للعودة إلى الحجم التلقائي.',
  'app.pos.kept2': 'تظهر التغييرات على صورة الشيك فورًا وتُحفظ على هذا الجهاز حتى تحفظها. يُعاد تفعيل القفل عند الطباعة أو إعادة التحميل.',
  'app.pos.nudgeX': 'تحريك النص يمينًا (مم، القيمة السالبة = يسارًا)',
  'app.pos.nudgeY': 'تحريك النص لأسفل (مم، القيمة السالبة = لأعلى)',
  'app.pos.reset': 'إعادة التعيين إلى القالب',
  'app.pos.shifted': 'هل تخرج الطباعة مزاحة؟ اضبطها هنا',
  'app.pos.shiftedNote': '(معظم المستخدمين لا يحتاجون إلى هذا)',
  'app.pos.title': 'مواضع النص',
  'app.preview': 'معاينة الشيك مع النص الذي أدخلته',
  'app.print.print': 'طباعة الشيك',
  'app.print.printLong': '2. طباعة الشيك',
  'app.print.test': 'طباعة تجريبية',
  'app.print.testLong': '1. طباعة تجريبية (ورق عادي)',
  'app.skip': 'الانتقال إلى نموذج الشيك',
  'app.wordmark': 'fillmycheque، طباعة شيك',

  // --- Emails (sent by the mail relay; apps-script/MailText.gs is built from these) ---
  'mail.approved.subject': 'تمت الموافقة على وصولك إلى fillmycheque',
  'mail.approved.text': 'تمت الموافقة على طلبك لاستخدام fillmycheque. أعدّ كلمة المرور للبدء:',
  'mail.codeIgnore': 'إذا لم تطلب هذا الرمز، فيمكنك تجاهل هذه الرسالة؛ ربما كتب أحدهم بريدك الإلكتروني عن طريق الخطأ.',
  'mail.deleted.photos': 'صور الشيكات المحفوظة على أجهزتك فقط تبقى عليها إلى أن تمسحها من متصفحك.',
  'mail.deleted.subject': 'حُذف حسابك في fillmycheque',
  'mail.deleted.text': 'حُذف حسابك في fillmycheque وكل ما كان مخزنًا فيه.',
  'mail.digest.link': 'فتح صفحة المسؤول',
  'mail.digest.subject': 'fillmycheque: طلبات وصول بانتظار المراجعة',
  // {count} requests are waiting, {newCount} of them arrived since the last summary
  'mail.digest.text#zero': 'لا توجد طلبات وصول بانتظار مراجعتك ({newCount} جديد منذ الملخص الأخير).',
  'mail.digest.text#one': 'طلب وصول واحد بانتظار مراجعتك ({newCount} جديد منذ الملخص الأخير).',
  'mail.digest.text#two': 'طلبا وصول بانتظار مراجعتك ({newCount} جديد منذ الملخص الأخير).',
  'mail.digest.text#few': '{count} طلبات وصول بانتظار مراجعتك ({newCount} جديد منذ الملخص الأخير).',
  'mail.digest.text#many': '{count} طلب وصول بانتظار مراجعتك ({newCount} جديد منذ الملخص الأخير).',
  'mail.digest.text#other': '{count} طلب وصول بانتظار مراجعتك ({newCount} جديد منذ الملخص الأخير).',
  'mail.emailChanged.notYou': 'إذا لم تكن تتوقع ذلك، فرُدّ على هذه الرسالة للتواصل مع المسؤول.',
  'mail.emailChanged.subject': 'تم تغيير بريدك الإلكتروني في fillmycheque',
  'mail.emailChanged.text': 'تم تغيير البريد الإلكتروني لحسابك في fillmycheque. سجّل الدخول بالعنوان الجديد من الآن فصاعدًا.',
  'mail.expires': 'تنتهي صلاحيته خلال 5 دقائق.',
  'mail.hello': 'مرحبًا،',
  // {name} is the name the admin typed for the invited person
  'mail.helloName': 'مرحبًا {name}،',
  'mail.invited.subject': 'أنت مدعو إلى fillmycheque',
  'mail.invited.text': 'أنت مدعو لاستخدام fillmycheque لتعبئة شيكاتك. أعدّ كلمة المرور للبدء:',
  'mail.locked.notYou': 'إذا لم تكن أنت، فغيّر كلمة المرور فور تمكنك من تسجيل الدخول مرة أخرى، ورُدّ على هذه الرسالة لإبلاغ المسؤول.',
  'mail.locked.ok': 'إذا كنت أنت، فانتظر قليلًا ثم حاول مرة أخرى.',
  'mail.locked.subject': 'أُوقف تسجيل الدخول إلى حسابك في fillmycheque مؤقتًا',
  'mail.locked.text': 'جرت عدة محاولات بكلمة مرور خاطئة على حسابك في fillmycheque، لذا أُوقف تسجيل الدخول مؤقتًا.',
  'mail.openApp': 'فتح fillmycheque',
  'mail.pwChanged.notYou': 'إذا لم تكن أنت، فتواصل مع المسؤول بالرد على هذه الرسالة.',
  'mail.pwChanged.ok': 'إذا كنت أنت، فلا حاجة إلى أي إجراء آخر.',
  'mail.pwChanged.subject': 'تم تغيير كلمة مرورك في fillmycheque',
  'mail.pwChanged.text': 'تم للتو تغيير كلمة مرور حسابك في fillmycheque.',
  // security warning: keep "do not share this code" exactly
  'mail.pwchange.ignore': 'إذا لم تطلب تغيير كلمة المرور، فلا تشارك هذا الرمز مع أحد. غيّر كلمة المرور ورُدّ على هذه الرسالة لإبلاغ المسؤول.',
  'mail.pwchange.intro': 'استخدم هذا الرمز لتأكيد كلمة المرور الجديدة:',
  'mail.pwchange.subject': 'تأكيد تغيير كلمة المرور في fillmycheque',
  'mail.reset.intro': 'استخدم هذا الرمز لإعادة تعيين كلمة المرور:',
  'mail.reset.subject': 'رمز إعادة تعيين كلمة المرور في fillmycheque',
  'mail.setup.intro': 'استخدم هذا الرمز لإعداد كلمة المرور:',
  'mail.setup.subject': 'رمز الإعداد في fillmycheque',
  'mail.setupLink': 'إعداد كلمة المرور',
  'mail.signin.ignore': 'إذا لم تحاول تسجيل الدخول، فيمكنك تجاهل هذه الرسالة؛ ربما كتب أحدهم بريدك الإلكتروني عن طريق الخطأ.',
  'mail.signin.intro': 'رمز تسجيل الدخول الخاص بك هو:',
  'mail.signin.subject': 'رمز تسجيل الدخول إلى fillmycheque',
  // {note} is the note the admin typed
  'mail.support.note': 'ملاحظة من المسؤول: {note}',
  'mail.support.subject': 'تم تحديث قالب في حسابك في fillmycheque',
  'mail.support.test': 'يُرجى اختباره على ورق عادي أولًا قبل الطباعة على شيك حقيقي. يمكنك التراجع عن التغيير من قائمة القوالب خلال 30 يومًا.',
  // {templateName} is the template's name; keep the quotation marks around it
  'mail.support.text': 'عدّل المسؤول قالب شيك أو أضافه في حسابك: «{templateName}».',

  // --- Main app: amount in words ---
  'app.words.applied': 'تم التطبيق – يستخدم الشيك الآن صياغتك.',
  'app.words.automatic': 'تمت العودة إلى الصياغة التلقائية.',
  'app.words.langKept': 'تغيّرت اللغة – بقي النص غير المحفوظ كما هو. انقر ✓ لاعتماده، أو ألغِ التحديد لاستخدام الصياغة التلقائية.',
  'app.words.langReset': 'تغيّرت اللغة – تُستخدم الصياغة التلقائية لهذه اللغة. تبقى صياغتك المعدّلة محفوظة وتعود عند اختيار لغتها.',
  'app.words.needAmount': 'أدخل مبلغًا صالحًا أولًا.',
  'app.words.reset': 'تغيّر المبلغ – عادت الصياغة إلى الوضع التلقائي. عدّلها مرة أخرى عند الحاجة.',
  'app.words.typeHint': 'اكتب صياغتك، ثم انقر ✓ (أو اضغط Enter) لوضعها على الشيك.'
});
