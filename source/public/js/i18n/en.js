/*
 * fillmycheque - English interface text (source of truth for every language)
 * Copyright (c) 2026 Mohamed Abdelgawwad. All rights reserved.
 */

// Keys are flat and grouped by area. Placeholders are written {name} and
// filled by code as plain text; "key#one" / "key#other" are plural forms.
// The comment above a key gives translators its context.

export default Object.freeze({

  // --- Formats: durations, dates and numbers ---
  // short date with the year, e.g. "31 Jan 2025"
  'fmt.date.long': '{day} {month} {year}',
  // short date in the current year, e.g. "7 Dec"
  'fmt.date.short': '{day} {month}',
  // short duration in whole hours
  'fmt.dur.h#one': '{count} h',
  'fmt.dur.h#other': '{count} h',
  // short duration, hours and minutes: {h} and {min} are the fmt.dur.h and fmt.dur.min texts
  'fmt.dur.hMin': '{h} {min}',
  // short duration in minutes
  'fmt.dur.min#one': '{count} min',
  'fmt.dur.min#other': '{count} min',
  // short duration under a minute, {count} is seconds
  'fmt.dur.s#one': '{count} s',
  'fmt.dur.s#other': '{count} s',
  // relative wait, {time} is a short duration such as "12 min"
  'fmt.in': 'in {time}',
  // short month names
  'fmt.month.0': 'Jan',
  'fmt.month.1': 'Feb',
  'fmt.month.2': 'Mar',
  'fmt.month.3': 'Apr',
  'fmt.month.4': 'May',
  'fmt.month.5': 'Jun',
  'fmt.month.6': 'Jul',
  'fmt.month.7': 'Aug',
  'fmt.month.8': 'Sep',
  'fmt.month.9': 'Oct',
  'fmt.month.10': 'Nov',
  'fmt.month.11': 'Dec',
  // a percentage, {n} is a whole number
  'fmt.percent': '{n} %',
  'fmt.words.days#one': '{count} day',
  'fmt.words.days#other': '{count} days',
  'fmt.words.hours#one': '{count} hour',
  'fmt.words.hours#other': '{count} hours',
  // {hours} and {minutes} are already worded, e.g. "1 hour 5 minutes"
  'fmt.words.hoursMinutes': '{hours} {minutes}',
  'fmt.words.minutes#one': '{count} minute',
  'fmt.words.minutes#other': '{count} minutes',
  'fmt.words.underMinute': 'less than a minute',

  // --- Error and status messages ---
  // {share} is a percentage such as "85 %"
  'err.allowanceNear': 'You\'ve used {share} of this month\'s save allowance. Saving stops when it runs out and starts again next month; printing always works.',
  'err.badCode': 'That code didn\'t work. Check the latest email and try again.',
  // {tries} is "2 tries left" (err.badCode.triesLeft)
  'err.badCode.tries': 'That code didn\'t work. {tries} for this code.',
  'err.badCode.triesLeft#one': '{count} try left',
  'err.badCode.triesLeft#other': '{count} tries left',
  'err.badCredentials': 'Email or password is wrong.',
  'err.codeCancelled.flow': 'This code is cancelled after too many tries. Send a new code to try again.',
  'err.codeCancelled.signin': 'This code is cancelled after too many tries. Sign in again to get a new one.',
  'err.codeExpired': 'This code has expired. Codes last 5 minutes.',
  'err.flowExpired.flow': 'This step timed out. Enter your email again to get a new code.',
  'err.flowExpired.signin': 'Your sign-in timed out. Enter your password again to get a new code.',
  'err.invalidInput': 'Some of the details are not valid. Check them and try again.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.flow': 'Your account is locked for {wait} after too many wrong attempts. We emailed you a warning. Wasn\'t you? The email explains how to change your password.',
  // {wait} is a short duration, e.g. "1 h"
  'err.locked.signin': 'Sign-in is locked for {wait} after too many wrong attempts. We emailed you a warning. Wasn\'t you? The email explains how to change your password.',
  'err.mailUnavailable': 'We couldn\'t send the email right now. Try again in a few minutes.',
  'err.notConfigured': 'The service is not set up yet. Try again later.',
  'err.offline': 'You\'re offline. Check your connection and try again.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.flow': 'Too many wrong attempts. Try again in {wait}.',
  // {wait} is a duration in words, e.g. "15 minutes"
  'err.paused.signin': 'Too many wrong attempts. Sign-in is paused for {wait}.',
  'err.rateLimited': 'Too many requests in a short time. Please wait {wait} and try again.',
  'err.rateLimited.month': 'You\'ve used this month\'s save allowance for your account. Saving starts again in {wait}. Printing still works.',
  'err.rateLimited.month.save': 'You\'ve used this month\'s save allowance for your account. Saving starts again in {wait}. Printing still works. Your changes are still here and kept on this device.',
  'err.rateLimited.save': 'Too many requests in a short time. Please wait {wait} and try again. Your changes are still here and kept on this device.',
  'err.resendWait': 'A code was sent a moment ago. You can get a new one in {wait}.',
  'err.server': 'Something went wrong on our side. Try again in a minute.',
  'err.servicePaused': 'Saving is paused until next month (free limit reached). Printing still works and your changes are kept on this device.',
  'err.signedOut': 'You\'ve been signed out. Sign in again to save templates. What you typed is still here.',
  'err.tooManyCodes': 'Too many codes requested. Try again in {wait}.',
  'err.weakPassword': 'This password doesn\'t meet the rules below.',

  // --- Field validation ---
  'field.code': 'Enter the 6-digit code from the email.',
  'field.email': 'Enter a valid email address.',
  'field.name': 'Enter your name (up to 60 characters).',
  'field.note': 'The note can be up to 140 characters.',
  'field.password': 'Enter your password.',

  // --- Common words and buttons ---
  // button
  'common.cancel': 'Cancel',
  // button
  'common.continue': 'Continue',
  // a button held during a wait, e.g. "Sign in (in 14:32)"; {wait} is "in 14:32"
  'common.heldButton': '{label} ({wait})',
  'common.loading': 'Loading…',
  // button
  'common.ok': 'OK',
  'common.optional': '(optional)',
  // button
  'common.save': 'Save',
  // short confirmation after saving
  'common.saved': 'Saved',
  // button
  'common.tryAgain': 'Try again',

  // --- Passwords ---
  // button that hides the typed password again
  'auth.password.hide': 'Hide',
  'auth.password.level.0': 'Weak',
  'auth.password.level.1': 'Weak',
  'auth.password.level.2': 'Fair',
  'auth.password.level.3': 'Good',
  'auth.password.level.4': 'Strong',
  'auth.password.match': 'Passwords match',
  // screen reader note after a rule that is met
  'auth.password.met': '(met)',
  'auth.password.noMatch': 'Passwords don\'t match yet',
  // screen reader note after a rule that is not met
  'auth.password.notMet': '(not met)',
  'auth.password.ruleEmailName': 'Contains your email name',
  // {min} is the minimum length, {n} the number of characters typed
  'auth.password.ruleLength': 'At least {min} characters ({n})',
  'auth.password.ruleNoEmailName': 'Doesn\'t contain your email name',
  'auth.password.ruleNotCommon': 'Not a common password',
  // button that shows the typed password
  'auth.password.show': 'Show',
  // {level} is Weak, Fair, Good or Strong
  'auth.password.strength': 'Strength: {level}',
  'auth.password.strengthNone': 'Strength: -',
  // read by screen readers after Show/Hide
  'auth.password.toggleSuffix': 'password',

  // --- Email code step (sign-in, set-up, reset) ---
  'auth.code.cancelled': 'Code cancelled.',
  // screen reader name of the other boxes
  'auth.code.digit': 'Digit {n} of {total}',
  'auth.code.expired': 'Code expired.',
  // {time} is a countdown such as 4:12
  'auth.code.expiresIn': 'Code expires in {time}',
  // screen reader name of the first box; {label} is the field label, {total} is 6
  'auth.code.firstDigit': '{label}, digit 1 of {total}',
  // label of the six code boxes
  'auth.code.label': '6-digit code',
  'auth.code.newSent': 'A new code is on its way. It can take a minute; check Spam too.',
  'auth.code.resend': 'Resend code',
  // {time} is a countdown such as 0:45
  'auth.code.resendIn': 'Resend code in {time}',

  // --- Times and devices ---
  // shown when the server could not tell the browser or system
  'device.unknown': 'Unknown device',
  // {date} is a short date, {time} a clock time, e.g. "7 Dec, 14:32"
  'time.dateTime': '{date}, {time}',
  // {day} is a short date, {time} a clock time
  'time.dayTime': '{day} {time}',
  // a sign-in that is happening now
  'time.now': 'now',
  // {time} is a clock time such as 08:10
  'time.today': 'today {time}',
  'time.todayCap': 'Today',
  // {time} is a clock time such as 18:20
  'time.yesterday': 'yesterday {time}',
  'time.yesterdayCap': 'Yesterday',

  // --- Profile pages (shared by users and the admin) ---
  // label of the name field
  'profile.name': 'Name',
  'profile.noSignins': 'No sign-ins to show.',
  // after the password heading, {date} is a short date
  'profile.passwordChanged': 'last changed {date}',
  // badge next to the current device in the sign-in list
  'profile.thisDevice': 'This device',

  // --- Language switcher ---
  // label of the language select (read by screen readers)
  'lang.label': 'Language',

  // --- Page titles (browser tab) ---
  'title.admin': 'Admin · fillmycheque',
  'title.adminSetup': 'Admin setup · fillmycheque',
  'title.adminSignin': 'Admin sign-in · fillmycheque',
  'title.app': 'Print a cheque · fillmycheque',
  'title.notFound': 'Page not found · fillmycheque',
  'title.request': 'Request access · fillmycheque',
  'title.reset': 'Forgot password · fillmycheque',
  'title.setup': 'Set up your password · fillmycheque',
  'title.signin': 'Sign in · fillmycheque',

  // --- Sign-in, request access, set-up and reset pages ---
  // link or button back to the sign-in page
  'auth.backToSignin': 'Back to sign in',
  'auth.code.checkEmail': 'Check your email',
  // link back to the email step
  'auth.code.differentEmail': 'Use a different email',
  // button
  'auth.code.sendNew': 'Send a new code',
  // button
  'auth.code.verify': 'Verify',
  'auth.confirmPassword': 'Confirm password',
  // label of the email field
  'auth.email': 'Email',
  'auth.newPassword': 'New password',
  'auth.passwordLead': 'Long passphrases and spaces are welcome (up to 128 characters).',
  'auth.passwordsDiffer': 'The two passwords don\'t match. Type the same password in both fields.',
  'auth.request.doneNote': 'Usually within a day. No need to send it again.',
  // {email} is the address the person typed
  'auth.request.doneText': 'If it\'s approved, you\'ll get an email at {email} with a link to set up your password.',
  'auth.request.doneTitle': 'Your request was sent to the admin',
  'auth.request.lead': 'The owner approves each person by hand.',
  'auth.request.name': 'Your name',
  'auth.request.note': 'Short note for the admin',
  // button
  'auth.request.submit': 'Send request',
  'auth.request.title': 'Request access',
  // {email} is the address the person typed
  'auth.reset.codeSent': 'If an account exists for {email}, we sent a 6-digit code.',
  'auth.reset.continue': 'Continue to fillmycheque',
  'auth.reset.doneText': 'Other devices were signed out. We emailed you a confirmation.',
  'auth.reset.doneTitle': 'Password changed',
  'auth.reset.lead': 'Enter your email and we\'ll send you a 6-digit code to choose a new password.',
  'auth.reset.passwordLead': 'Saving signs you out on your other devices.',
  'auth.reset.passwordTitle': 'Choose a new password',
  // button
  'auth.reset.save': 'Save new password',
  'auth.reset.step1': '1 · Email',
  'auth.reset.step2': '2 · Code',
  'auth.reset.step3': '3 · New password',
  'auth.reset.step4': '4 · Done',
  'auth.reset.title': 'Forgot password',
  // button
  'auth.saveAndSignin': 'Save and sign in',
  // button
  'auth.sendCode': 'Send code',
  // {link} is the "Forgot password" link
  'auth.setup.already': 'Already set a password? {link}',
  // {email} is the address the person typed
  'auth.setup.codeSent': 'If {email} is approved and has no password yet, we sent a 6-digit code.',
  'auth.setup.codeTitle': 'Enter the code',
  'auth.setup.forgotLink': 'Forgot password',
  'auth.setup.lead': 'Your access was approved. Enter your email to get a code.',
  'auth.setup.passwordTitle': 'Choose a password',
  'auth.setup.title': 'Set up your password',
  // {email} is the masked address, e.g. a•••@example.com
  'auth.signin.codeSent': 'We emailed a 6-digit code to {email}. It can take a minute; check Spam too.',
  'auth.signin.forgot': 'Forgot password?',
  'auth.signin.lead': 'Sign in with your email and password. We\'ll then email you a 6-digit code.',
  // {link} is the "Request access" link
  'auth.signin.newHere': 'New here? {link}',
  'auth.signin.notice.deleted': 'Your account and all its data were deleted. Your photos and drafts on this device were cleared too.',
  'auth.signin.notice.loggedOutAll': 'You were logged out on every device.',
  'auth.signin.password': 'Password',
  'auth.signin.privacy': 'The beneficiary, amount and date you type never leave your device.',
  'auth.signin.requestAccess': 'Request access',
  // button
  'auth.signin.submit': 'Sign in',
  // button
  'auth.signin.verify': 'Verify and sign in',
  // step indicator, e.g. "Step 1 of 2"
  'auth.step': 'Step {n} of {total}',
  // stands in for the address until the page fills it in
  'auth.thisEmail': 'this email',

  // --- Page not found ---
  'notFound.signin': 'Go to sign in',
  'notFound.text': 'The page you asked for does not exist or has moved.',
  'notFound.title': 'Page not found',

  // --- Admin messages ---
  // {share} is a percentage such as "85 %"
  'admin.err.allowanceNear': 'Support changes have used {share} of the admin\'s save allowance for this month. Users\' own saves are not affected.',
  // {tip} is the clock tip
  'admin.err.badCode': 'That code didn\'t work. {tip}',
  'admin.err.badCode.setup': 'That code didn\'t work. Check the phone\'s time is set automatically.',
  // {tries} is "2 tries left", {tip} the clock tip
  'admin.err.badCode.tries': 'That code didn\'t work. {tries} before a 15-minute lock. {tip}',
  'admin.err.badCredentials.forgot': 'Those details didn\'t work. Check the email, the authenticator code and the recovery code.',
  'admin.err.badCredentials.setup': 'The setup token or the admin email is wrong.',
  'admin.err.badPassword': 'The current password is wrong.',
  'admin.err.clockTip': 'Tip: check the phone\'s clock is set automatically.',
  'admin.err.confirmMismatch': 'The email you typed doesn\'t match this user\'s email.',
  'admin.err.confirmRequired': 'Tick "I understand their current version will be replaced" to overwrite.',
  'admin.err.conflict': 'The user saved this template meanwhile. Reload it to see their version, then make your change again.',
  'admin.err.editNotAllowed': 'The user doesn\'t allow the admin to edit positions and sizes.',
  'admin.err.emailTaken': 'That email address already has an account or a request.',
  'admin.err.flowExpired': 'Your sign-in timed out. Enter your password again.',
  'admin.err.flowExpired.forgot': 'This step timed out. Start the password reset again.',
  'admin.err.flowExpired.setup': 'This setup step timed out. Start again from the setup token.',
  'admin.err.invalidPhoto': 'We couldn\'t read this photo. Use a JPG or PNG; it will be shrunk to 400 KB.',
  'admin.err.invalidState': 'This user was changed meanwhile (perhaps in another tab). The list has been refreshed.',
  // {wait} is a short duration
  'admin.err.locked': 'Sign-in is locked for {wait} after too many wrong attempts.',
  'admin.err.nameTaken': 'The user already has a template with that name.',
  'admin.err.notFound': 'This item no longer exists. The list has been refreshed.',
  'admin.err.photoNotAllowed': 'The user doesn\'t allow the admin to view or replace the cheque photo.',
  'admin.err.photoNotOnline': 'The user keeps this photo on their own device only, so there is no account copy to replace.',
  // {wait} is a wait in words
  'admin.err.rateLimited.kept': 'Too many requests in a short time. Please wait {wait} and try again. What you entered is still here.',
  // {wait} is a wait in words
  'admin.err.rateLimited.month': 'Support changes have used the admin\'s save allowance for this month. They start again in {wait}. Your edits are still in the editor; nothing was changed for the user.',
  'admin.err.servicePaused': 'Saving is paused until next month because the monthly storage limit is nearly used. Your edits are still in the editor; nothing was changed for the user.',
  'admin.err.setupClosed': 'Setup is closed. The admin account is already set up.',
  'admin.err.signedOut': 'You\'ve been signed out. Sign in again to continue.',
  'admin.err.stepupCancelled': 'Cancelled. Nothing was changed.',
  'admin.err.stepupRequired': 'This needs a fresh code from Microsoft Authenticator.',
  'admin.err.supportNotStarted': 'Support mode has ended. Open the user\'s templates again from Users.',
  'admin.err.templateLimit': 'The user already has 20 templates. Overwrite one instead of saving a new version.',
  'admin.err.tooLarge': 'This photo is too large even after shrinking. Choose another photo.',
  'admin.err.userLimit': 'The user limit is reached. Remove an account before adding another.',
  'admin.field.code': 'Enter the 6-digit code from Microsoft Authenticator.',
  'admin.field.email': 'Enter a valid email address.',
  'admin.field.fields': 'One of the positions is outside the allowed range.',
  'admin.field.name': 'Enter a name (up to 60 characters).',
  'admin.field.newEmail': 'Enter a valid new email address, different from the current one.',
  'admin.field.note': 'The note can be up to 200 characters.',
  'admin.field.nudge': 'The shift must be between -20 and 20 mm.',
  'admin.field.password': 'Enter the password.',
  'admin.field.recoveryCode': 'Enter a recovery code in the form XXXX-XXXX.',
  'admin.field.token': 'Enter the setup token.',

  // --- Admin recovery codes ---
  'admin.codes.copied': 'Copied. Paste them into your password manager.',
  // button
  'admin.codes.copy': 'Copy',
  'admin.codes.copyFailed': 'Couldn\'t copy here. Use Download .txt or Print instead.',
  // button
  'admin.codes.download': 'Download .txt',
  'admin.codes.downloadLink': 'Download',
  // {file} is the file name
  'admin.codes.downloaded': 'Downloaded {file}. Move it somewhere safe.',
  'admin.codes.eachOnce': 'Each works one time.',
  // {date} is yyyy-mm-dd
  'admin.codes.fileCreated': 'Created {date}',
  'admin.codes.fileLine1': 'Each code works one time. Keep this file somewhere safe and private.',
  'admin.codes.fileLine2': 'Use a code to sign in when your phone is not with you, or together with',
  'admin.codes.fileLine3': 'an authenticator code to reset the admin password.',
  // first line of the downloaded file
  'admin.codes.fileTitle': 'fillmycheque - admin recovery codes',
  // {n} codes left of {total}
  'admin.codes.left': 'Recovery code used. You have {n} of {total} left.',
  // {n} codes left of {total}, 3 or fewer
  'admin.codes.leftLow': 'Recovery code used. You have {n} of {total} left. Generate new codes from your profile soon.',
  'admin.codes.listLabel': 'Recovery codes',
  'admin.codes.oldGone': 'Your old codes no longer work.',
  'admin.codes.once': 'Shown only once.',
  // button
  'admin.codes.print': 'Print',
  'admin.codes.printTitle': 'fillmycheque - admin recovery codes. Each code works one time. Keep this page somewhere safe.',
  'admin.codes.saved': 'I\'ve saved them somewhere safe',

  // --- Admin sign-in and console ---
  'admin.audit.action': 'Action',
  'admin.audit.allUsers': 'All users',
  'admin.audit.caption': 'Audit events',
  // button
  'admin.audit.clear': 'Clear filters',
  'admin.audit.details': 'Details',
  'admin.audit.filters': 'Filters',
  'admin.audit.lead': 'Every admin action and sign-in, newest first. Read-only; nothing here contains codes, passwords or cheque text.',
  // pager button, newer entries
  'admin.audit.newer': 'Newer',
  // pager button, older entries
  'admin.audit.older': 'Older',
  'admin.audit.template': 'Template',
  'admin.audit.time': 'Time',
  'admin.audit.title': 'Audit log',
  'admin.audit.user': 'User',
  // {admin} is the "Admin" tag
  'admin.brand': 'fillmycheque {admin}',
  // label of the code boxes
  'admin.codeFromApp': '6-digit code from Microsoft Authenticator',
  'admin.confirmNewPassword': 'Confirm new password',
  'admin.email': 'Admin email',
  'admin.forgot.codeLabel': 'Microsoft Authenticator code',
  'admin.forgot.lead': 'No email is used. Prove it\'s you with both:',
  'admin.forgot.note': 'Uses up that recovery code; other sessions are signed out.',
  'admin.forgot.recovery': 'One recovery code',
  // button
  'admin.forgot.submit': 'Continue to new password',
  'admin.forgot.title': 'Admin · Forgot password',
  'admin.loggedOut': 'You\'re logged out.',
  // button
  'admin.logout': 'Log out',
  'admin.meters.label': 'Usage',
  'admin.nav.analytics': 'Analytics',
  'admin.nav.audit': 'Audit log',
  'admin.nav.label': 'Admin',
  'admin.nav.profile': 'Profile',
  'admin.nav.users': 'Users',
  'admin.nav.workspace': 'My cheques',
  // read by screen readers after "My cheques"
  'admin.nav.workspaceNote': '(opens the print page)',
  'admin.newpw.lead': 'You\'ll be signed in on this device. Other admin sessions are signed out.',
  'admin.newpw.title': 'Choose a new admin password',
  'admin.passwordReset': 'Password changed. Other sessions were signed out.',
  'admin.passwordsDiffer': 'The two passwords don\'t match.',
  'admin.profile.openFailed': 'The profile could not be opened right now. Reload the page to try again.',
  'admin.session.endAlert': 'Your admin session ends soon (4-hour limit).',
  // {time} is the time left
  'admin.session.endWarn': 'Your admin session ends in {time} (4-hour limit). Finish what you are doing; you will need to sign in again.',
  // {time} is the time left, e.g. "3 h 12 min"
  'admin.session.endsIn': 'Session ends in {time}',
  'admin.session.idleAlert': 'You will be signed out soon because nothing has happened for a while.',
  // {time} is the time left
  'admin.session.idleWarn': 'You\'ll be signed out in {time} because nothing has happened for a while.',
  'admin.session.underMinute': 'under a minute',
  // keep “fillmycheque · admin” as it is: it is the name shown in the app
  'admin.signin.codeLead': 'Open the app and look for “fillmycheque · admin”. Codes change every 30 seconds.',
  'admin.signin.codeTitle': 'Enter the 6-digit code from Microsoft Authenticator',
  'admin.signin.lead': 'Sign in with the admin email and password, then a code from Microsoft Authenticator.',
  'admin.signin.recoveryCode': 'Recovery code',
  'admin.signin.recoveryLead': 'Type one of the recovery codes you saved when the authenticator was set up.',
  'admin.signin.recoveryTitle': 'Use a recovery code',
  'admin.signin.recoveryWarn': 'Each recovery code works once. After signing in you\'ll see how many of 10 are left; replace the authenticator or make new codes from your profile.',
  'admin.signin.sessionNote': 'Admin sessions end after 4 hours, or 30 minutes without activity.',
  // button
  'admin.signin.submit': 'Sign in as admin',
  'admin.signin.useCode': 'Use authenticator code instead',
  'admin.signin.useRecovery': 'Phone not with you? Use a recovery code instead',
  'admin.skip': 'Skip to content',
  // button
  'admin.staySignedIn': 'Stay signed in',
  'admin.stepup.action.approve': 'Approving',
  'admin.stepup.action.block': 'Blocking',
  'admin.stepup.action.email': 'Changing an email',
  'admin.stepup.action.invite': 'Inviting someone',
  'admin.stepup.action.other': 'This action',
  'admin.stepup.action.remove': 'Removing a user',
  'admin.stepup.action.support': 'Opening support mode',
  'admin.stepup.action.unblock': 'Unblocking',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.text': '{action} needs a fresh code from Microsoft Authenticator.',
  // {action} is one of the admin.stepup.action texts, {min} is a short duration such as "23 min"
  'admin.stepup.textAge': '{action} needs a fresh code from Microsoft Authenticator (last one was {min} ago).',
  // {action} is one of the admin.stepup.action texts
  'admin.stepup.textUnderMinute': '{action} needs a fresh code from Microsoft Authenticator (last one was less than a minute ago).',
  'admin.stepup.title': 'Confirm it\'s you',
  'admin.stepup.tryLater': 'Cancel and try again later.',
  'admin.support.bannerLabel': 'Support mode',
  // tag after the brand name
  'admin.tag': 'Admin',
  // button
  'admin.users.inviteButton': '+ Invite by email',
  'admin.users.tabsLabel': 'User lists',
  'admin.users.title': 'Users',
  // screen reader name of the logo link
  'admin.wordmarkLabel': 'fillmycheque admin, users',

  // --- Admin setup page ---
  'adminSetup.account': 'Account',
  'adminSetup.backToQr': 'Back to the QR code',
  'adminSetup.before': 'Before you start',
  // {admin} is the "Admin" tag
  'adminSetup.brand': 'fillmycheque {admin} setup',
  'adminSetup.checking': 'Checking setup…',
  'adminSetup.closedText': 'The admin account is already set up, or no setup token is configured.',
  'adminSetup.closedTitle': 'Setup is closed.',
  'adminSetup.codesTitle': 'Save your recovery codes',
  // button
  'adminSetup.confirm': 'Confirm',
  'adminSetup.confirmLead': 'Enter the 6-digit code the app now shows.',
  'adminSetup.confirmTitle': 'Confirm it works',
  'adminSetup.emailHint': 'The address set as ADMIN_EMAIL in the server settings.',
  // button
  'adminSetup.finish': 'Finish',
  'adminSetup.goSignin': 'Go to admin sign-in',
  'adminSetup.key': 'Key',
  'adminSetup.lead': 'One-time setup of the admin account with Microsoft Authenticator. Have your phone ready.',
  'adminSetup.manualToggle': 'Can\'t scan? Enter code manually',
  'adminSetup.newPassword': 'New admin password',
  'adminSetup.qrLabel': 'QR code to add fillmycheque admin to Microsoft Authenticator',
  // {app} is "Microsoft Authenticator"
  'adminSetup.scan1': 'Open {app}',
  // {plus} is the + button, {other} the menu entry
  'adminSetup.scan2': 'Tap {plus} → {other}',
  'adminSetup.scan3': 'Scan this QR code',
  // button
  'adminSetup.scanNext': 'I\'ve added it – next',
  // menu entry in the authenticator app; use the wording the app shows in this language
  'adminSetup.scanOther': 'Other account (Google, Facebook, etc.)',
  'adminSetup.scanTitle': 'Add this site to the app',
  'adminSetup.timeBased': 'Time-based',
  'adminSetup.token': 'Setup token',
  'adminSetup.type': 'Type',
  'adminSetup.wrongTip': 'Wrong? Check the phone\'s time is set automatically.',

  // --- Admin usage meters ---
  'admin.meters.emails': 'Emails today',
  // {limit} emails a day, {reserve} kept for codes
  'admin.meters.emailsNote': 'At {limit}, emails stop until tomorrow. The last {reserve} are kept for users\' sign-in codes.',
  'admin.meters.emailsUnknown': 'The mail relay didn\'t answer, so today\'s count is unknown.',
  'admin.meters.full': 'Limit reached',
  // {used} of {limit}, e.g. "12 / 100"
  'admin.meters.ofLimit': '{used} / {limit}',
  // {used} of {limit}, approximately
  'admin.meters.ofLimitApprox': '{used} / {limit} (approx.)',
  'admin.meters.over': '(over 80%)',
  // a count of an unknown value
  'admin.meters.unknown': 'unknown',
  'admin.meters.writes': 'Blob writes this month',
  // {limit} writes a month
  'admin.meters.writesNote': 'At {limit}, saving pauses until next month (no bill). Printing still works.',

  // --- Admin users ---
  // button
  'admin.users.approve': 'Approve',
  'admin.users.approved': 'Approved {email}. We emailed them a link to set their password.',
  'admin.users.approvedNoMail': 'Approved {email}, but the email with the set-up link couldn\'t be sent. Ask them to open the site and choose "Set up".',
  'admin.users.aria.approve': 'Approve {email}',
  'admin.users.aria.block': 'Block {email}',
  'admin.users.aria.changeEmail': 'Change email of {email}',
  'admin.users.aria.open': 'Open templates of {email}',
  'admin.users.aria.reject': 'Reject {email}',
  'admin.users.aria.remove': 'Remove {email}',
  'admin.users.aria.unblock': 'Unblock {email}',
  'admin.users.aria.view': 'View templates of {email}',
  // button
  'admin.users.block': 'Block',
  'admin.users.blockActive': 'They are signed out everywhere at once and can\'t sign in until you unblock them. Their templates are kept.',
  'admin.users.blockPending': 'Their request moves to Blocked and they cannot ask again with this email until you unblock them. Like any request, it is deleted 30 days after it was made.',
  'admin.users.blockTitle': 'Block {email}?',
  'admin.users.blocked': 'Blocked {email}.',
  'admin.users.caption.active': 'Active users',
  'admin.users.caption.blocked': 'Blocked users',
  'admin.users.caption.pending': 'Pending users',
  'admin.users.changeEmail': 'Change email',
  // button
  'admin.users.changeEmailMenu': 'Change email…',
  'admin.users.changeEmailNote': 'They are signed out everywhere and both addresses get an email about the change. They sign in with the new address and their current password.',
  'admin.users.col.actions': 'Actions',
  'admin.users.col.email': 'Email',
  'admin.users.col.lastSignin': 'Last sign-in',
  'admin.users.col.name': 'Name',
  'admin.users.col.note': 'Note',
  'admin.users.col.perms': 'Lets admin…',
  'admin.users.col.requested': 'Requested',
  'admin.users.col.templates': 'Templates',
  'admin.users.currentEmail': 'Current email: {email}',
  'admin.users.emailChanged': 'Email changed from {from} to {to}.',
  'admin.users.empty.active': 'No active users yet. Approve a request or invite someone by email.',
  'admin.users.empty.blocked': 'Nobody is blocked.',
  'admin.users.empty.pending': 'No requests waiting. New access requests appear here.',
  // label of the select that chooses the language of the invitation email
  'admin.users.inviteLang': 'Email language',
  'admin.users.inviteNote': 'Their account is active straight away. We email them a link to set their password.',
  // button
  'admin.users.inviteSubmit': 'Send invitation',
  'admin.users.inviteTitle': 'Invite by email',
  'admin.users.invited': 'Invitation sent to {email}.',
  'admin.users.invitedNoMail': 'Account created for {email}, but the invitation email couldn\'t be sent. Ask them to open the site and choose "Set up".',
  'admin.users.newEmail': 'New email',
  // button
  'admin.users.openTemplates': 'Open templates',
  'admin.users.perm.canEdit': 'Can edit positions and sizes',
  'admin.users.perm.canPhoto': 'can view and replace the photo',
  'admin.users.perm.cannotEdit': 'Cannot edit positions and sizes',
  'admin.users.perm.cannotPhoto': 'cannot view the photo',
  // short, after ✓ or ✕
  'admin.users.perm.edit': 'edit',
  // short, after ✓ or ✕
  'admin.users.perm.photo': 'photo',
  // {edit} and {photo} are the two permission sentences
  'admin.users.perm.spoken': '{edit}, {photo}',
  // button
  'admin.users.reject': 'Reject',
  // button
  'admin.users.rejectConfirm': 'Reject request',
  'admin.users.rejectText': 'The request from {email} is deleted. No email is sent.',
  'admin.users.rejectTitle': 'Reject this request?',
  'admin.users.rejected': 'Request from {email} rejected.',
  // button
  'admin.users.removeMenu': 'Remove…',
  // button
  'admin.users.removeSubmit': 'Remove user and all data',
  'admin.users.removeTitle': 'Remove {email}?',
  'admin.users.removeType': 'Type their email to confirm',
  'admin.users.removeTypeHint': 'Type: {email}',
  'admin.users.removeWarn': 'All their data is deleted: the account, every template, photos kept in the account and the activity list. This cannot be undone.',
  'admin.users.removed': 'Removed {email} and all their data.',
  'admin.users.tab.active': 'Active',
  'admin.users.tab.blocked': 'Blocked',
  'admin.users.tab.pending': 'Pending',
  // tab name with its count, e.g. "Pending (2)"
  'admin.users.tabLabel': '{name} ({count})',
  // button
  'admin.users.unblock': 'Unblock',
  'admin.users.unblocked': 'Unblocked {email}. They can sign in again.',
  'admin.users.unblockedPending': 'Unblocked {email}. Their request is back in Pending for you to approve or reject.',
  // button
  'admin.users.viewOnly': 'View only',

  // --- Stored audit and activity details ---
  'detail.accessRestored': 'Access restored',
  'detail.accountDeleted': 'Account and all its data deleted',
  'detail.addedFrom': 'Added as a new template from "{name}": {changes}',
  'detail.adminSetUp': 'Admin account set up with an authenticator app',
  // automatic text size
  'detail.auto': 'auto',
  // a field and the axis X or Y, e.g. "Date X"
  'detail.axis': '{field} {axis}',
  // one position change, e.g. "Date X 12 → 13"
  'detail.change': '{what} {from} → {to}',
  'detail.changedOnProfile': 'Changed on the profile page',
  'detail.deletedByOwner': 'Account deleted by its owner',
  'detail.digest': 'Daily summary sent: {count} pending, {newCount} new',
  'detail.field.date': 'Date',
  'detail.field.figures': 'Amount',
  'detail.field.nudge': 'Whole print',
  'detail.field.payee': 'Beneficiary',
  'detail.field.words1': 'Amount in words',
  'detail.field.words2': 'Amount in words line 2',
  'detail.freshCode': 'Fresh authenticator code used',
  'detail.freshCodeNoMail': 'Fresh authenticator code used; the approval email could not be sent',
  // {changes} lists the position changes
  'detail.fromTemplate': 'From "{name}": {changes}',
  'detail.invitationSent': 'Invitation sent',
  'detail.inviteNotSent': 'Account created; the invitation email could not be sent',
  'detail.newRecoveryCodes': 'New recovery codes; the old ones no longer work',
  'detail.noChanges': 'No position changes',
  'detail.openedInSupport': 'Opened in support mode',
  'detail.passwordRecovery': 'Password + recovery code',
  'detail.passwordTotp': 'Password + authenticator app',
  'detail.photoNotAllowed': 'Photo not loaded (not allowed)',
  'detail.photoReplaced': 'Cheque photo replaced',
  'detail.photoViewed': 'Cheque photo viewed',
  'detail.previousAddress': 'Previous address {email}; signed out everywhere',
  'detail.purge': 'Daily clean-up: {pending} pending requests, {prev} kept versions, {otp} code records, {audit} audit events, {orphans} files of deleted accounts',
  'detail.recoveryForReset': 'Used to reset the password',
  'detail.recoveryForSignin': 'Used to sign in',
  'detail.recoveryForTotp': 'Used to replace the authenticator app',
  'detail.replacedPhoto': 'Replaced the cheque photo of "{name}"',
  'detail.requestDeclined': 'Access request declined',
  'detail.resetWithFactors': 'Reset with authenticator app and recovery code',
  // between two changes
  'detail.separator': '; ',
  'detail.signedOutAllDevices': 'Signed out on every device',
  'detail.signedOutEverywhere': 'Signed out everywhere',
  // text size of a field, e.g. "Amount size"
  'detail.size': '{field} size',
  'detail.supportEnded': 'Support session ended',
  'detail.supportEndedUser': 'The admin finished helping with your templates',
  'detail.supportStartedUser': 'The admin opened your templates to help you',
  'detail.supportSwitched': 'Ended by starting support for another user',
  'detail.totpReplaced': 'Authenticator app replaced',
  'detail.viewedPhoto': 'Viewed the cheque photo of "{name}"',
  'detail.viewedTemplate': 'Viewed template "{name}"',

  // --- Admin audit log ---
  'admin.audit.a.adminLocked': 'Admin sign-in paused or locked',
  'admin.audit.a.adminLogoutAll': 'Admin logged out everywhere',
  'admin.audit.a.adminPassword': 'Admin password changed',
  'admin.audit.a.adminSetup': 'Admin account set up',
  'admin.audit.a.adminSignin': 'Admin sign-in',
  'admin.audit.a.approved': 'Approved user',
  'admin.audit.a.blocked': 'Blocked user',
  'admin.audit.a.deletedSelf': 'User deleted their account',
  'admin.audit.a.digest': 'Daily digest sent',
  'admin.audit.a.emailChanged': 'Changed user email',
  'admin.audit.a.invited': 'Invited user',
  'admin.audit.a.overwrote': 'Overwrote template',
  'admin.audit.a.purge': 'Daily clean-up',
  'admin.audit.a.recoveryNew': 'New recovery codes',
  'admin.audit.a.recoveryUsed': 'Recovery code used',
  'admin.audit.a.rejected': 'Rejected request',
  'admin.audit.a.removed': 'Removed user',
  'admin.audit.a.replacedPhoto': 'Replaced photo',
  'admin.audit.a.reverted': 'User reverted an admin change',
  'admin.audit.a.savedNew': 'Saved new version',
  'admin.audit.a.supportEnded': 'Ended support mode',
  'admin.audit.a.supportStarted': 'Started support mode',
  'admin.audit.a.totpReplaced': 'Authenticator replaced',
  'admin.audit.a.unblocked': 'Unblocked user',
  'admin.audit.a.viewedPhoto': 'Viewed photo',
  'admin.audit.a.viewedTemplate': 'Viewed template',
  'admin.audit.allActions': 'All actions',
  'admin.audit.group.admin': 'Admin',
  'admin.audit.group.support': 'Support mode',
  'admin.audit.group.system': 'System',
  'admin.audit.group.users': 'Users',
  'admin.audit.lastDays#one': 'Last {count} day',
  'admin.audit.lastDays#other': 'Last {count} days',
  'admin.audit.lastYear': 'Last year',
  'admin.audit.noEvents': 'No events match these filters.',
  'admin.audit.noOlder': 'No older events.',
  // {note} is the admin's note
  'admin.audit.note': 'note “{note}”',
  // {from} and {to} are entry numbers
  'admin.audit.showing': 'Showing {from}–{to}, newest first',
  // tag before support actions
  'admin.audit.supportTag': 'Support',
  // action filter entry, e.g. "Support: Viewed photo"
  'admin.audit.tagged': '{tag}: {label}',

  // --- Main app: text positions ---
  // screen reader name of a − button, e.g. "Date, Across X: minus 0.5 mm"
  'app.pos.aria.minus': '{field}, {what}: minus {step} {unit}',
  // screen reader name of a + button
  'app.pos.aria.plus': '{field}, {what}: plus {step} {unit}',
  // screen reader name, {field} is the row label
  'app.pos.aria.pt': '{field}, text size in points (empty = auto)',
  // screen reader name, {field} is the row label
  'app.pos.aria.x': '{field}, across (X) in mm',
  // screen reader name, {field} is the row label
  'app.pos.aria.y': '{field}, down (Y) in mm',
  // automatic size, {n} is the size in use
  'app.pos.autoValue': 'auto ({n})',
  // button
  'app.pos.backToAuto': 'Back to auto size',
  // badge
  'app.pos.changedByAdmin': 'changed by admin',
  'app.pos.kept': 'The previous value was kept.',
  'app.pos.label.date': 'Date',
  'app.pos.label.figures': 'Amount in figures (box)',
  'app.pos.label.payee': 'Beneficiary name',
  'app.pos.label.words1': 'Amount in words – line 1',
  'app.pos.label.words2': 'Amount in words – line 2',
  'app.pos.locked': '🔒 Locked – tick to edit',
  // unit, millimetres
  'app.pos.mm': 'mm',
  // {n} is a number of millimetres
  'app.pos.mmValue': '{n} mm',
  // unit, points
  'app.pos.pt': 'pt',
  'app.pos.ptAuto': 'pt (auto)',
  'app.pos.ptFixed': 'pt (fixed)',
  // {n} is a number of points
  'app.pos.ptValue': '{n} pt',
  // {max} in mm
  'app.pos.rangeNudge': 'The shift must be between -{max} and {max} mm.',
  // {min} and {max} in mm
  'app.pos.rangeX': 'Across (X) must be between {min} and {max} mm.',
  // {min} and {max} in mm
  'app.pos.rangeY': 'Down (Y) must be between {min} and {max} mm.',
  'app.pos.sameAsLine1': 'same as line 1',
  'app.pos.short.date': 'Date',
  'app.pos.short.figures': 'Amount',
  // the shift of the whole print
  'app.pos.short.nudge': 'Shift',
  'app.pos.short.payee': 'Beneficiary',
  'app.pos.short.words1': 'Words 1',
  'app.pos.short.words2': 'Words 2',
  'app.pos.showAll': 'Show all',
  'app.pos.showOne': 'Show one',
  'app.pos.sizeSameAsLine1': 'Text size: same as line 1',
  'app.pos.stepPt': 'Size pt',
  'app.pos.stepX': 'Across X',
  'app.pos.stepY': 'Down Y',
  'app.pos.unlocked': '🔓 Unlocked – editing',

  // --- Common ---
  // character counter, e.g. "22 / 200"
  'common.counter': '{n} / {max}',
  'common.done': 'Done',

  // --- Main app: templates ---
  'app.tpl.addedByAdmin': 'Added by admin',
  // {name} is the quoted template name in bold
  'app.tpl.adminAdded': 'The admin added {name}. Print a test page on plain paper before using it on a real cheque.',
  'app.tpl.adminAddedOn': 'The admin added {name} on {date}. Print a test page on plain paper before using it on a real cheque.',
  'app.tpl.adminChanged': 'The admin changed {name}. Print a test page on plain paper before using it on a real cheque.',
  'app.tpl.adminChangedOn': 'The admin changed {name} on {date}. Print a test page on plain paper before using it on a real cheque.',
  'app.tpl.adminSaved': 'The admin saved “{name}” on {when}.',
  'app.tpl.aria.delete': 'Delete {name}',
  'app.tpl.aria.rename': 'Rename {name}',
  'app.tpl.aria.revert': 'Revert admin change to {name}',
  'app.tpl.aria.use': 'Use {name}',
  'app.tpl.cantLoad': 'Your templates can\'t be loaded right now.',
  'app.tpl.conflictHint': 'Reload discards your unsaved edits. Save as copy keeps both.',
  'app.tpl.conflictTitle': 'This template changed since you opened it',
  // suggested name of a copy
  'app.tpl.copyName': '{name} (copy)',
  'app.tpl.create': 'Create',
  'app.tpl.created': 'Created “{name}”. Print a test page on plain paper, adjust if needed, then save.',
  // {date} and {time} of a save
  'app.tpl.dateAt': '{date} at {time}',
  // suggested name of a new template
  'app.tpl.defaultName': 'My cheque',
  'app.tpl.delete': 'Delete',
  'app.tpl.deleteText': 'Its positions and any photo kept with it are deleted.',
  'app.tpl.deleteTitle': 'Delete ‘{name}’? This can\'t be undone.',
  'app.tpl.deleted': 'Deleted “{name}”.',
  'app.tpl.draftRestored': 'Unsaved position changes for “{name}” from your last visit were restored. Save them, or use Reset to template.',
  'app.tpl.editedByAdmin': 'Edited by admin',
  'app.tpl.gone': 'That template no longer exists.',
  'app.tpl.goneRefreshed': 'That template no longer exists. The list was refreshed.',
  'app.tpl.gotIt': 'Got it',
  // {time} is a short duration such as "5 min" or "3 h"
  'app.tpl.ago': '{time} ago',
  'app.tpl.inUse': 'In use',
  'app.tpl.justNow': 'just now',
  // button that closes the dialog and keeps the edits
  'app.tpl.keepEditing': 'Keep editing',
  'app.tpl.keptUntil': 'old version kept until {date}',
  'app.tpl.limit': 'You have {max} templates, the most allowed. Delete one you no longer use first.',
  'app.tpl.loadedLatest': 'Loaded the latest version of “{name}”.',
  'app.tpl.nameLabel': 'Template name',
  'app.tpl.nameLength': 'Enter a name of 1 to {max} characters.',
  'app.tpl.nameTaken': 'You already have a template with that name. Choose another name.',
  'app.tpl.newIntro': 'Do a test print on plain paper before using it on a real cheque.',
  'app.tpl.newTitle': 'New template from the standard layout',
  'app.tpl.notSaved': 'Your changes were not saved.',
  'app.tpl.notSavedList': 'Your changes ({changes}) were not saved.',
  'app.tpl.nothingToRevert': 'The old version is no longer kept, so there is nothing to revert.',
  // {date} as "7 Dec"
  'app.tpl.onDay': 'on {date}',
  'app.tpl.otherDevice': '“{name}” was saved on another device on {when}.',
  'app.tpl.photoAccount': 'photo in your account',
  'app.tpl.photoDevice': 'photo on this device',
  'app.tpl.printTest': 'Print test page',
  // text in quotation marks
  'app.tpl.quoted': '“{text}”',
  'app.tpl.recently': 'recently',
  'app.tpl.reloadTheirs': 'Reload their version',
  'app.tpl.rename': 'Rename',
  'app.tpl.renameTitle': 'Rename template',
  'app.tpl.renamed': 'Renamed to “{name}”.',
  'app.tpl.revert': 'Revert admin change',
  'app.tpl.revertConflict': 'This template was saved in another tab or window. Reload the page to see that version, then revert again if you still want to.',
  'app.tpl.revertText': 'The admin\'s change is removed and the version from before it is restored.',
  'app.tpl.revertTitle': 'Go back to your version of “{name}”?',
  'app.tpl.reverted': 'Your version of “{name}” is back.',
  'app.tpl.saveCopy': 'Save copy',
  'app.tpl.saveCopyButton': 'Save as copy…',
  'app.tpl.saveCopyIntro': 'The current positions are saved as a new template. “{name}” stays as it was.',
  'app.tpl.saveCopyTitle': 'Save as a copy',
  'app.tpl.saveMineCopy': 'Save mine as a copy',
  'app.tpl.saveNewButton': 'Save as new template…',
  'app.tpl.saveNewIntro': 'The current positions are saved as a new template.',
  'app.tpl.saveNewTitle': 'Save as a new template',
  'app.tpl.saveOffline': 'Save (offline)',
  'app.tpl.saveTo': 'Save to “{name}”',
  'app.tpl.saved': 'Saved “{name}”.',
  // {when} as "2 min ago"
  'app.tpl.savedAgo': 'Saved {when}',
  'app.tpl.savedAs': 'Saved as “{name}”. It is now the template in use.',
  'app.tpl.savedOn': 'saved {date}',
  'app.tpl.standardNote': 'Printing uses the standard layout until they load. Do a test print on plain paper first.',
  'app.tpl.stillHere': 'Not saved. Your changes are still here and kept on this device.',
  'app.tpl.unsaved': 'Unsaved changes – kept on this device until you save',
  'app.tpl.use': 'Use',
  'app.tpl.yours': 'Yours',

  // --- Admin support mode ---
  // heading over the permissions, {name} is the user's first name
  'admin.support.allows': '{name} allows',
  // screen reader name, {field} is the row label
  'admin.support.aria.pt': '{field}, text size in points, empty for auto',
  // screen reader name, {field} is the row label
  'admin.support.aria.x': '{field}, across X in mm',
  // screen reader name, {field} is the row label
  'admin.support.aria.y': '{field}, down Y in mm',
  'admin.support.backToUsers': 'Back to users',
  // {email} is the user's address
  'admin.support.banner': 'Support mode: editing the templates of {email} – every action is logged and the user is notified',
  // {changes} lists the edits
  'admin.support.changed': 'Changed: {changes}',
  'admin.support.colPt': 'Size (pt)',
  'admin.support.colText': 'Text',
  'admin.support.colX': 'Across X (mm)',
  'admin.support.colXShort': 'X mm',
  'admin.support.colY': 'Down Y (mm)',
  'admin.support.colYShort': 'Y mm',
  'admin.support.confirmOverwrite': 'I understand their current version will be replaced',
  'admin.support.discard': 'Discard changes',
  'admin.support.discardText': 'Your changes to “{name}” are not saved.',
  'admin.support.discardTitle': 'Discard your changes?',
  'admin.support.emptyText': 'No user\'s templates are open. Open them from Users with “Open templates”.',
  'admin.support.exit': 'Exit support mode',
  'admin.support.howToSave': 'How to save',
  // {name} is the user's name or email
  'admin.support.listTitle': '{name}\'s templates',
  'admin.support.modeNew': 'Save as new version (recommended)',
  'admin.support.modeOver': 'Overwrite this template',
  'admin.support.newHint': 'Creates “{name}”. Their original is untouched.',
  'admin.support.noChanges': 'No changes yet.',
  'admin.support.noPhoto': 'No photo is kept in the account for this template. Showing the standard cheque image; sample text only.',
  'admin.support.noTemplates': 'This user has no templates yet.',
  'admin.support.noteLabel': 'Note to user (shown on the badge and in the email)',
  'admin.support.nudgeX': 'Move all text right (mm, negative = left)',
  'admin.support.nudgeY': 'Move all text down (mm, negative = up)',
  'admin.support.off': 'Off',
  'admin.support.on': 'On',
  'admin.support.openAgain': 'Open their templates',
  'admin.support.overHint': 'Old version kept 30 days; they can revert.',
  'admin.support.overwrite': 'Overwrite template',
  'admin.support.overwritten': 'Template overwritten: {name}. The user is told by email about the first change in this support session.',
  'admin.support.ownPhoto': 'Showing the user\'s own cheque photo with sample text. It is never printed.',
  'admin.support.permEdit': 'edit positions/sizes',
  'admin.support.permPhoto': 'view/replace photo',
  'admin.support.permsLabel': 'What the user allows',
  'admin.support.photoNotAllowed': 'User has not allowed photo access. Showing the standard cheque image; sample text only.',
  'admin.support.photoReplaced': 'Photo replaced. The user is told about it in their activity list.',
  'admin.support.photoShrink': 'Shrunk to a JPEG of at most 400 KB in this browser before it is sent.',
  'admin.support.posHelp': 'mm from the cheque\'s left edge / top edge to the start of the text and its baseline. Leave the size empty for auto.',
  'admin.support.posTitle': 'Text positions – “{name}”',
  'admin.support.previewLabel': 'Preview of the template on the cheque image with sample text',
  'admin.support.ptRange': 'Text size must be between {min} and {max} pt, or empty for auto.',
  'admin.support.readOnly': '{name} doesn\'t allow the admin to edit positions and sizes, so this view is read-only.',
  'admin.support.reload': 'Reload template',
  'admin.support.replacePhoto': 'Replace photo',
  'admin.support.replacePhotoPick': 'Replace photo…',
  'admin.support.replaceText': 'The photo kept in their account for “{name}” is replaced. This cannot be undone. They are notified.',
  'admin.support.replaceTitle': 'Replace their cheque photo?',
  'admin.support.sameShort': '= line 1',
  'admin.support.saveNew': 'Save as new version',
  'admin.support.saveTitle': 'Save to {name}\'s account',
  'admin.support.savedNew': 'Saved as a new version: {name}. The user is told by email about the first change in this support session.',
  'admin.support.savingOff': 'Saving is off',
  'admin.support.sending': 'Shrinking and sending the photo…',
  'admin.support.stillOn': 'Support mode is still on',
  'admin.support.stillOnText': 'You were helping {email}. Open their templates again or exit support mode.',
  'admin.support.title': 'Support mode',
  'admin.support.turnOn': 'They can turn this on in their profile.',

  // --- Admin profile ---
  'admin.profile.addPhoneTitle': 'Add the new phone',
  'admin.profile.authTitle': 'Authenticator',
  'admin.profile.changePassword': 'Change password',
  'admin.profile.codesLabel': 'Recovery codes:',
  // {n} codes left of {total}
  'admin.profile.codesLeft': '{n} of {total} left',
  'admin.profile.codesNotSaved': 'The new recovery codes were closed before they were saved. Generate new codes again and keep them somewhere safe; the old ones no longer work.',
  'admin.profile.codesNote': 'New codes replace all old ones. Needs an authenticator code.',
  'admin.profile.codesReady': 'New recovery codes are ready. The old ones no longer work.',
  'admin.profile.confirmPhone': 'Confirm new phone',
  'admin.profile.confirmWithCode': 'Confirm with a Microsoft Authenticator code',
  'admin.profile.connected': 'Microsoft Authenticator connected',
  'admin.profile.currentPassword': 'Current password',
  'admin.profile.email': 'Admin email',
  'admin.profile.emailHint': 'Set in the Vercel settings; change it there.',
  'admin.profile.generate': 'Generate new codes',
  'admin.profile.logoutAll': 'Log out everywhere',
  'admin.profile.logoutAllNote': 'Signs out every device, this one too.',
  'admin.profile.logoutAllText': 'Signs out every admin session, this one too. You will need your password and an authenticator code to sign in again.',
  'admin.profile.logoutAllTitle': 'Log out everywhere?',
  'admin.profile.newCodesTitle': 'Your new recovery codes',
  'admin.profile.newEntryCode': '6-digit code from the new entry',
  'admin.profile.newPhone': '(new phone)',
  'admin.profile.notReplaced': 'The authenticator was not replaced.',
  'admin.profile.nothingChanged': 'Nothing changed. Your current authenticator still works.',
  'admin.profile.oneCodeUsed': 'One recovery code was used.',
  'admin.profile.passwordChanged': 'Password changed. Your other admin sessions were signed out.',
  'admin.profile.qrLabel': 'QR code to add fillmycheque admin to Microsoft Authenticator on the new phone',
  'admin.profile.recoveryCode': 'Recovery code',
  'admin.profile.regenText': 'New codes replace all old ones; the old codes stop working at once. Enter the current code from Microsoft Authenticator to continue.',
  'admin.profile.regenTitle': 'Generate new recovery codes',
  'admin.profile.replaceButton': 'Replace…',
  'admin.profile.replaceNote': 'Needs the current authenticator code or a recovery code.',
  'admin.profile.replaceText': 'Use this when you move to a new phone. First confirm it is you with the current code from Microsoft Authenticator, or with one recovery code if the old phone is gone.',
  'admin.profile.replaceTitle': 'Replace authenticator',
  'admin.profile.replaced': 'New authenticator connected. Your other admin sessions were signed out. Delete the old “fillmycheque · admin” entry from the old phone.',
  // screen reader only, after the code count
  'admin.profile.runningLow': '(running low)',
  'admin.profile.samePassword': 'Choose a new password that is different from the current one.',
  // {app} is the app name in bold
  'admin.profile.scan1': 'Open {app} on the new phone',
  'admin.profile.scanLead': 'Then enter the 6-digit code the new entry shows.',
  // {date} is a short date
  'admin.profile.setUp': 'set up {date}',
  'admin.profile.signins': 'Recent sign-ins',
  'admin.profile.timedOut': 'This step timed out. Start the replacement again; your current authenticator still works.',
  'admin.profile.title': 'Profile',
  'admin.profile.useCode': 'Use an authenticator code instead',
  'admin.profile.useRecovery': 'Old phone gone? Use a recovery code instead',
  'admin.profile.usesUp': 'Uses up that recovery code.',

  // --- Admin analytics ---
  'admin.an.allActive': 'Every active user signed in within the last {days} days.',
  'admin.an.c.active': 'Active users',
  'admin.an.c.activeSum': 'Users who signed in or used the app: {today} today, {last7} in the last 7 days and {last30} in the last 30 days.',
  'admin.an.c.emails': 'Emails sent',
  'admin.an.c.emailsNote': 'The limit is per day ({limit}); choose Days to compare each day with it.',
  'admin.an.c.emailsSum': '{count} emails sent by the app in this period.',
  'admin.an.c.emailsSumPeak': '{count} emails sent by the app in this period, most on {day} ({peak}).',
  'admin.an.c.funnel': 'Access requests and accounts',
  'admin.an.c.funnelSum': '{requests} access requests, {approved} approved, {invited} invited, {rejected} rejected, {removed} accounts removed in this period.',
  'admin.an.c.hist': 'Templates per user',
  'admin.an.c.histSum': 'How many active users have how many templates.',
  'admin.an.c.newUsers': 'New users over time',
  'admin.an.c.newUsersSum': '{accounts} new accounts (approved or invited) and {requests} requests in this period.',
  'admin.an.c.pace': 'Storage writes this month',
  'admin.an.c.paceHint': 'Point at a day, or focus the chart and use the arrow keys, to read its values.',
  'admin.an.c.paceSum': 'Writes add up to {count} so far and are on pace for {projected} by the end of the month, against a free limit of {limit}.',
  'admin.an.c.prints': 'Prints over time',
  'admin.an.c.printsNote': 'Your own prints (from My cheques) are counted apart from users and shown as a separate part.',
  'admin.an.c.printsSum': '{count} prints by users in {range}, {pct} of them test prints.',
  'admin.an.c.printsSumMine': '{count} prints by users in {range}, {pct} of them test prints; your own prints are shown separately.',
  'admin.an.c.reads': 'Storage reads per month',
  'admin.an.c.readsSum': '{count} reads so far this month of the {limit} free each month.',
  'admin.an.c.signins': 'Sign-ins',
  'admin.an.c.signinsNote': 'Failed counts wrong passwords and codes, including attempts for unknown emails.',
  'admin.an.c.signinsSum': '{ok} successful sign-ins and {failed} failed attempts ({pct}), with {locks} pauses or locks.',
  'admin.an.c.writes': 'Storage writes per month',
  'admin.an.c.writesSum': '{count} writes so far this month of the {limit} free each month; saving templates pauses at {pause}.',
  'admin.an.col.email': 'Email',
  'admin.an.col.lastPrint': 'Last print',
  'admin.an.col.lastSignin': 'Last sign-in',
  'admin.an.col.name': 'Name',
  'admin.an.col.real': 'Real',
  'admin.an.col.share': 'Test share',
  'admin.an.col.templates': 'Templates',
  'admin.an.col.test': 'Test',
  'admin.an.col.users': 'Users',
  'admin.an.day': 'Day',
  'admin.an.daysAgo#one': '{count} day ago',
  'admin.an.daysAgo#other': '{count} days ago',
  'admin.an.hist.more': '{count} or more templates',
  // a range such as "3–5"
  'admin.an.hist.range': '{range} templates',
  'admin.an.hist.templates#one': '{count} template',
  'admin.an.hist.templates#other': '{count} templates',
  'admin.an.i.emailsPeak': 'Emails peaked at {count} on {day} (limit {limit}).',
  'admin.an.i.emailsPeakClose': 'Emails peaked at {count} on {day} (limit {limit}), close to the daily limit.',
  'admin.an.i.emailsPeakPerDay': 'Emails peaked at {count} on {day} (limit {limit} a day).',
  'admin.an.i.failed': '{pct}% of sign-in attempts failed.',
  'admin.an.i.failedLocks': '{pct}% of sign-in attempts failed ({locks} pauses or locks).',
  'admin.an.i.idle#one': '{count} user has not signed in for {days} days or more.',
  'admin.an.i.idle#other': '{count} users have not signed in for {days} days or more.',
  'admin.an.i.neverSignedIn#one': '{count} approved user has never signed in.',
  'admin.an.i.neverSignedIn#other': '{count} approved users have never signed in.',
  'admin.an.i.noPrints': 'No prints were counted in this period.',
  'admin.an.i.noTemplate#one': '{count} active user has no template yet.',
  'admin.an.i.noTemplate#other': '{count} active users have no template yet.',
  'admin.an.i.oneUser': 'One user made {pct}% of the prints in the months shown ({name}).',
  'admin.an.i.pending#one': '{count} access request is waiting for a decision.',
  'admin.an.i.pending#other': '{count} access requests are waiting for a decision.',
  'admin.an.i.printsDown': 'Prints down {pct}% against {period} ({count} now).',
  'admin.an.i.printsStarted': 'Prints started: {count} in this period, none in {period}.',
  'admin.an.i.printsUp': 'Prints up {pct}% against {period} ({count} now).',
  'admin.an.i.reads': 'Storage reads on pace for {count} of {limit} this month.',
  'admin.an.i.testShare': 'Test prints are {pct}% of all prints.',
  'admin.an.i.testShareHigh': 'Test prints are {pct}% of all prints; users may need help with calibration.',
  'admin.an.i.writes': 'Storage writes on pace for {count} of {limit} this month ({pct}%).',
  'admin.an.i.writesPause': 'Storage writes on pace for {count} of {limit} this month; saving templates pauses at {pause}% ({pct}%).',
  'admin.an.inactiveTitle': 'Inactive users',
  'admin.an.includeMine': 'Include my own prints',
  'admin.an.insights': 'Insights',
  'admin.an.lead': 'How the service is used: prints, users, sign-ins, emails and storage. Counts only; nothing typed on a cheque is ever stored. A print is counted when the print dialog opened from Print or Test print completes (browsers cannot tell a printed page from a cancelled dialog).',
  'admin.an.loading': 'Loading analytics…',
  'admin.an.manage': 'Manage accounts in Users',
  // month and year, e.g. "Dec 2026"
  'admin.an.month': '{month} {year}',
  'admin.an.monthHead': 'Month',
  'admin.an.neverSignedIn': 'Never signed in',
  'admin.an.noChange': 'no change',
  'admin.an.noTop': 'No prints counted for current users in the months shown.',
  'admin.an.nothing': 'Nothing stands out yet.',
  // a percentage
  'admin.an.pct': '{n}%',
  'admin.an.period': 'Period',
  // the period compared with
  'admin.an.prev.days': 'the 30 days before',
  'admin.an.prev.weeks': 'the 12 weeks before',
  'admin.an.range.all': 'All time',
  'admin.an.range.days': 'Last 30 days',
  'admin.an.range.months': 'Last 12 months',
  'admin.an.range.weeks': 'Last 12 weeks',
  'admin.an.rangeIn.all': 'all time',
  // inside a sentence: "12 prints by users in the last 30 days"
  'admin.an.rangeIn.days': 'the last 30 days',
  'admin.an.rangeIn.months': 'the last 12 months',
  'admin.an.rangeIn.weeks': 'the last 12 weeks',
  'admin.an.refresh': 'Refresh',
  'admin.an.s.active': 'Active users',
  'admin.an.s.activeMonth': 'Active users in the month',
  'admin.an.s.activeWeek': 'Active users (busiest day)',
  'admin.an.s.approved': 'Approved',
  'admin.an.s.dailyLimit': 'Daily limit',
  'admin.an.s.deleted': 'Deleted by owner',
  'admin.an.s.failed': 'Failed',
  'admin.an.s.freeLimit': 'Free limit',
  'admin.an.s.invited': 'Invited',
  'admin.an.s.locked': 'Paused or locked',
  'admin.an.s.myPrints': 'My prints',
  'admin.an.s.newAccounts': 'New accounts',
  'admin.an.s.onPace': 'On pace for',
  'admin.an.s.pausesAt': 'Saving pauses at',
  'admin.an.s.reads': 'Reads',
  'admin.an.s.realPrints': 'Real prints',
  'admin.an.s.rejected': 'Rejected',
  'admin.an.s.removed': 'Removed by you',
  'admin.an.s.requests': 'Access requests',
  'admin.an.s.reserve': 'Reserve for sign-in codes from',
  'admin.an.s.successful': 'Successful',
  'admin.an.s.testPrints': 'Test prints',
  'admin.an.s.writes': 'Writes',
  'admin.an.s.writesSoFar': 'Writes so far',
  'admin.an.seg.all': 'All',
  'admin.an.seg.days': 'Days',
  'admin.an.seg.months': 'Months',
  'admin.an.seg.weeks': 'Weeks',
  'admin.an.since': 'Data from {month} · {range} · approx. · Updated {time}. Days are UTC days.',
  'admin.an.tile.activeSub': '{count} in the last 30 days',
  'admin.an.tile.activeToday': 'Active users today',
  'admin.an.tile.emails': 'Emails today',
  'admin.an.tile.emailsSub': 'Daily limit of the mail account; the last {count} are kept for sign-in codes',
  'admin.an.tile.inactive': 'Inactive users',
  'admin.an.tile.inactiveSub': 'No sign-in for {days}+ days, or never',
  'admin.an.tile.newUsers': 'New users',
  'admin.an.tile.newUsersSub': '{approved} approved · {invited} invited',
  'admin.an.tile.pace': 'On pace for {count} (approx.)',
  'admin.an.tile.prints': 'Prints',
  'admin.an.tile.printsSub': '{real} real · {test} test',
  'admin.an.tile.reads': 'Storage reads this month',
  'admin.an.tile.waiting': 'Waiting requests',
  'admin.an.tile.waitingSub': '{count} active accounts',
  'admin.an.tile.writes': 'Storage writes this month',
  'admin.an.title': 'Analytics',
  'admin.an.topRemoved': 'Removed accounts: {real} real and {test} test prints, kept in the totals without names.',
  // {month} as "Dec 2026"
  'admin.an.topSince': 'Since {month}.',
  'admin.an.topTitle': 'Top users by prints',
  'admin.an.unknown': 'unknown',
  'admin.an.upFromZero': 'up from 0',
  // a change and the period compared with, e.g. "+25% vs the 30 days before"
  'admin.an.vs': '{change} vs {period}',
  'admin.an.week': 'Week',
  // week commencing, e.g. "w/c 30 Nov"
  'admin.an.weekOf': 'w/c {day}',

  // --- Admin charts ---
  'admin.chart.count': 'Count',
  'admin.chart.empty': 'Nothing counted in this period yet.',
  'admin.chart.hint': 'Point at a bar, or focus the chart and use the arrow keys, to read its values.',
  'admin.chart.legend': 'Legend',
  'admin.chart.period': 'Period',
  // screen reader name of a chart, {title} is its title
  'admin.chart.plotLabel': '{title}. Arrow keys read the values; the table below has every number.',
  // what a screen reader calls the chart element
  'admin.chart.role': 'chart',
  'admin.chart.showTable': 'Show as table',
  'admin.chart.step': 'Step',
  'admin.chart.total': 'Total {n}',

  // --- Main app: banners ---
  'app.banner.offline': 'You\'re offline. Printing works with the template already open; saving waits until you\'re back online.',
  'app.banner.offlineNoTemplate': 'You\'re offline. Your templates can\'t be loaded yet, so printing uses the standard layout. Do a test print on plain paper first.',
  'app.banner.signInAgain': 'Sign in again',

  // --- Main app: printing ---
  'app.main.applyWords': 'Click ✓ in the amount-in-words box to apply your edit first (or untick Edit amount in words).',
  'app.main.backToPrinting': 'Back to printing',
  'app.main.badAmount': 'Enter a valid amount, for example 1500 or 1500.50',
  // {fields} lists what is missing
  'app.main.fillIn': 'Please fill in {fields} first (or untick it).',
  // between the missing items
  'app.main.listSep': ', ',
  'app.main.logoutOffline': 'You\'re offline, so we couldn\'t sign you out on the server. The cheque details were removed from this device. Log out again when you are back online.',
  'app.main.missingAmount': 'a valid amount',
  'app.main.missingDate': 'the date',
  'app.main.missingPayee': 'the beneficiary name',
  'app.main.nothingTicked': 'Nothing is ticked to print. Tick at least one of date, beneficiary name or amount.',
  'app.main.profileFailed': 'Profile and settings could not be opened right now. Reload the page to try again.',
  // {words} and {figures} are the amount as it prints
  'app.main.words': 'In words: {words} ·  In figures: {figures}',
  'app.main.wordsEdited': 'In words (edited): {words} ·  In figures: {figures}',
  'app.main.wordsEmpty': 'Amount in words will appear here.',

  // --- Main app: profile ---
  'app.act.aTemplate': 'a template',
  // {name} is the quoted template name
  'app.act.added': 'Added template {name}',
  'app.act.changed': 'Changed {name}',
  // {changes} lists the position changes
  'app.act.changedWith': 'Changed {name} ({changes})',
  'app.act.empty': 'Nothing yet. When the admin opens or changes your templates, it shows here.',
  'app.act.ended': 'Finished helping with your templates',
  // unread badge, {n} items
  'app.act.new': '{n} new',
  'app.act.newBadge': 'New',
  // {note} is the admin's note
  'app.act.note': 'note: “{note}”',
  'app.act.other': 'Admin action on your account',
  'app.act.replacedPhoto': 'Replaced the cheque photo of {name}',
  'app.act.revert': 'Revert',
  'app.act.revertLabel': 'Revert the admin change to {name}',
  'app.act.reverted': 'You reverted the admin\'s change to {name}',
  'app.act.started': 'Opened your templates to help you',
  'app.act.title': 'Admin activity on my account',
  'app.act.viewedPhoto': 'Viewed the cheque photo of {name}',
  'app.act.viewedTemplate': 'Viewed template {name}',
  'app.del.button': 'Delete my account and all data…',
  'app.del.buttonShort': 'Delete my account…',
  'app.del.checkFields': 'Type {word} and your password, then try again.',
  'app.del.note': 'Removes templates, stored photos and your sign-in. Can\'t be undone.',
  'app.del.passwordNote': 'Enter your current password to confirm it is you.',
  'app.del.region': 'Delete account',
  'app.del.submit': 'Delete everything',
  'app.del.text': 'This removes your templates, photos kept in your account and your sign-in. Your photos and drafts on this device are cleared too; other accounts on this browser keep theirs.',
  'app.del.title': 'Delete your account and all data?',
  // {word} is DELETE in bold
  'app.del.typeWord': 'Type {word} to confirm',
  // {word} is DELETE, which is typed as it is
  'app.del.wrongPassword': 'That password is not right, so nothing was deleted. Too many wrong tries pause your account for 15 minutes.',
  'app.perm.edit': 'Admin may edit my positions/sizes',
  'app.perm.editText': 'Lets the owner fix a misaligned template. Each change is labelled, emailed to you and can be reverted.',
  'app.perm.photo': 'Admin may view/replace my cheque photo',
  'app.perm.photoText': 'Your photo shows your account details. With this off, the admin uses the standard cheque image.',
  'app.perm.title': 'What the admin may do with my account',
  'app.profile.activityRow': 'Admin activity',
  'app.profile.email': 'Email (your sign-in)',
  'app.profile.emailHint': 'To change your email, contact the admin.',
  'app.profile.emailHintShort': 'To change it, contact the admin.',
  'app.profile.emailShort': 'Email',
  'app.profile.langHint': 'Used for these pages and for the emails we send you.',
  'app.profile.logoutAllText': 'Signs out every device, this one too. You will need your password and an emailed code to sign in again.',
  'app.profile.more': 'More settings',
  'app.profile.title': 'Profile and settings',
  'app.pw.backToProfile': 'Back to profile',
  'app.pw.blocked': 'Nothing was changed. Try again later.',
  'app.pw.changed': 'Password changed. Your other devices were signed out and we emailed you a confirmation.',
  'app.pw.checkPasswords': 'Check the passwords and try again.',
  // {email} is the masked address
  'app.pw.codeLead': 'Enter the code we emailed to {email} to finish changing your password.',
  'app.pw.confirmTitle': 'Change password · confirm',
  'app.pw.enterCurrent': 'Enter your current password.',
  'app.pw.next': 'Next: we\'ll email you a code to confirm.',
  'app.pw.noMatch': 'The new passwords don\'t match.',
  'app.pw.notChanged': 'Your password was not changed.',
  'app.pw.timedOut': 'This step timed out. Click Continue to get a new code.',
  'app.pw.wrongCurrent': 'The current password is wrong. Too many wrong tries pause your account for 15 minutes.',
  'app.pw.yourEmail': 'your email',

  // --- Admin workspace ---
  'app.ws.back': 'Back to admin console',
  'app.ws.endSoon': 'Your admin session ends soon (4-hour limit).',
  'app.ws.endWarn': 'Your admin session ends in {time} (4-hour limit). Print or save what you need now; you will need to sign in again.',
  // {time} as "3 h 12 min"
  'app.ws.endsIn': 'Session ends in {time}',
  'app.ws.idleSoon': 'You will be signed out soon because nothing has happened for a while.',
  'app.ws.idleWarn': 'You\'ll be signed out in {time} because nothing has happened for a while.',
  'app.ws.note': 'your own templates, not a user’s account.',
  'app.ws.region': 'Admin workspace',
  'app.ws.stay': 'Stay signed in',
  'app.ws.title': 'My cheques (admin workspace)',
  'app.ws.underMinute': 'under a minute',
  'app.ws.wordmark': 'fillmycheque admin workspace, print a cheque',

  // --- Page titles ---
  'title.workspace': 'My cheques · Admin · fillmycheque',

  // --- Main app: cheque photo ---
  'app.photo.addFirst': 'Add a photo first.',
  'app.photo.addFirstHint': 'Add a photo first. It stays on this device unless you turn this on.',
  'app.photo.chooseFirst': 'Choose or create a template first.',
  'app.photo.copyDeleted': 'The copy in your account was deleted. The photo stays on this device.',
  'app.photo.deviceOnly': 'saved on this device only',
  'app.photo.inAccount': 'kept in your account (encrypted)',
  'app.photo.keepFailed': 'This browser couldn\'t keep the photo. Check that it is not in private mode and try again.',
  // {state} is "saved on this device only" in bold
  'app.photo.nowDevice': 'Now: {state}. Turn on to see it on your other devices.',
  'app.photo.nowKept': 'The photo is now kept in your account (encrypted).',
  // {state} is "kept in your account (encrypted)" in bold
  'app.photo.nowOnline': 'Now: {state} and on this device. Turn off to keep it on this device only.',
  'app.photo.off': 'Off',
  'app.photo.on': 'On',
  'app.photo.readError': 'We couldn\'t read this photo. Use a JPG or PNG; it will be shrunk to 400 KB.',
  'app.photo.readFailed': 'This browser couldn\'t read the photo. Choose it again.',
  'app.photo.remove': 'Remove photo',
  'app.photo.removeBoth': 'The photo is removed from this device and from your account. Printing is not affected.',
  'app.photo.removeDevice': 'The photo is removed from this device. Printing is not affected.',
  'app.photo.removeFailed': 'This browser couldn\'t remove the photo. Try again.',
  'app.photo.removeTitle': 'Remove the photo?',
  'app.photo.removed': 'Photo removed. The standard cheque image is shown again.',
  // {kb} is the size in kilobytes
  'app.photo.savedBoth': 'Photo saved on this device and in your account ({kb} KB).',
  'app.photo.savedDevice': 'Photo saved on this device ({kb} KB). It is only a guide and never prints.',
  'app.photo.shrinking': 'Shrinking the photo…',

  // --- Main app: page ---
  'app.bar.empty': 'You have no templates yet. Start from the standard cheque layout, do a test print on plain paper, then save it.',
  'app.bar.label': 'Template',
  'app.bar.loading': 'Loading your templates…',
  'app.bar.start': 'Start from standard layout',
  'app.form.amount': 'Amount (AED)',
  // keep the example number in Western digits
  'app.form.amountHint': 'e.g. 1500.50',
  'app.form.applyWords': 'Apply these words',
  'app.form.date': 'Date',
  'app.form.editWords': 'Edit amount in words',
  'app.form.label': 'Cheque details',
  'app.form.payee': 'Beneficiary name',
  'app.form.payeeHint': 'Name exactly as it should appear',
  'app.form.printAmount': 'Print the amount',
  'app.form.printDate': 'Print the date',
  'app.form.printPayee': 'Print the beneficiary name',
  'app.form.privacy': 'Date, beneficiary and amount stay on this device. They are never sent to the server, not even when you save a template.',
  'app.form.privacyShort': 'Never sent to the server.',
  'app.form.wordsLabel': 'Amount in words as it should be printed',
  'app.how.alone': 'alone',
  // {lead} is "Before using a real cheque:" in bold, {test} is the button name "Test print"
  'app.how.before': '{lead} cut a piece of plain paper to the cheque\'s size (195 × 95 mm), load it the same way and click {test}. Hold it over a cheque against a light. If the text is off, move it in Text positions or use "Print comes out shifted?" and test again.',
  'app.how.beforeLead': 'Before using a real cheque:',
  'app.how.colour': 'Black & white',
  'app.how.headers': 'off',
  'app.how.layout': 'Portrait',
  'app.how.margins': 'None',
  'app.how.scale': '100% / Default',
  // {alone} is the word "alone" in bold
  'app.how.step1': 'Put the cheque {alone} in your printer\'s paper slot (the rear or manual feed if it has one), the same way round as your test print, with the paper guide against it.',
  // {print} is the button name "Print cheque"
  'app.how.step2': 'Fill in the date, beneficiary and amount, then click {print}.',
  // placeholders are the print settings in bold; {paper} is A4
  'app.how.step3': 'In the print dialog: choose your printer, scale {scale} (not "Fit to page"), margins {margins}, headers and footers {headers}, {colour}. Paper size {paper}, layout {layout}.',
  'app.how.step4': 'Check the printed cheque, then sign it by hand. If anything is misaligned, destroy that cheque and use a new one. Don\'t correct it.',
  'app.how.title': 'How to print',
  'app.list.new': '+ New from standard layout',
  'app.menu.label': 'Menu',
  'app.menu.logout': 'Log out',
  'app.menu.open': 'Menu ▾',
  'app.menu.print': 'Print a cheque',
  'app.menu.profile': 'Profile & settings',
  'app.menu.templates': 'My templates',
  'app.phoneNote': 'Printing from a phone: test on plain paper first.',
  'app.photo.cleaned': 'Shrunk and cleaned in your browser (hidden GPS and camera data removed) before it is stored. It is only a guide on screen and never prints.',
  'app.photo.keep': 'Keep this photo in my account (encrypted)',
  'app.photo.take': '📷 Take or upload photo',
  'app.photo.tip': 'Tip: blur the account number and IBAN before uploading. Only the layout matters.',
  'app.photo.title': 'Cheque photo for this template',
  'app.photo.upload': '⬆ Upload cheque photo',
  'app.pos.chips': 'Choose the text to move',
  'app.pos.colPt': 'Text size',
  'app.pos.colX': 'Across (X)',
  'app.pos.colY': 'Down (Y)',
  'app.pos.help': 'mm from the cheque\'s left edge / top edge to the start of the text and its baseline; 1 cm = 10 mm. Text size in points: the box shows the size in use; type a number to fix it, clear the box to go back to auto.',
  'app.pos.kept2': 'Changes show on the cheque image straight away and are kept on this device until you save. The lock turns back on when you print or reload.',
  'app.pos.nudgeX': 'Move text right (mm, negative = left)',
  'app.pos.nudgeY': 'Move text down (mm, negative = up)',
  'app.pos.reset': 'Reset to template',
  'app.pos.shifted': 'Print comes out shifted? Adjust here',
  'app.pos.shiftedNote': '(most people never need this)',
  'app.pos.title': 'Text positions',
  'app.preview': 'Preview of the cheque with your text placed on it',
  'app.print.print': 'Print cheque',
  'app.print.printLong': '2. Print cheque',
  'app.print.test': 'Test print',
  'app.print.testLong': '1. Test print (plain paper)',
  'app.skip': 'Skip to the cheque form',
  'app.wordmark': 'fillmycheque, print a cheque',

  // --- Emails (sent by the mail relay; apps-script/MailText.gs is built from these) ---
  'mail.approved.subject': 'Your fillmycheque access was approved',
  'mail.approved.text': 'Your request to use fillmycheque was approved. Set up your password to start:',
  'mail.codeIgnore': 'If you did not ask for this code, you can ignore this email; someone may have typed your email by mistake.',
  'mail.deleted.photos': 'Cheque photos kept only on your devices stay there until you clear them in your browser.',
  'mail.deleted.subject': 'Your fillmycheque account was deleted',
  'mail.deleted.text': 'Your fillmycheque account and everything stored in it were deleted.',
  'mail.digest.link': 'Open the admin page',
  'mail.digest.subject': 'fillmycheque: access requests waiting',
  // {count} requests are waiting, {newCount} of them arrived since the last summary
  'mail.digest.text#one': '{count} access request is waiting for your review ({newCount} new since the last summary).',
  'mail.digest.text#other': '{count} access requests are waiting for your review ({newCount} new since the last summary).',
  'mail.emailChanged.notYou': 'If you did not expect this, reply to this email to contact the admin.',
  'mail.emailChanged.subject': 'Your fillmycheque email address was changed',
  'mail.emailChanged.text': 'The email address of your fillmycheque account was changed. Sign in with the new address from now on.',
  'mail.expires': 'It expires in 5 minutes.',
  'mail.hello': 'Hello,',
  // {name} is the name the admin typed for the invited person
  'mail.helloName': 'Hello {name},',
  'mail.invited.subject': 'You are invited to fillmycheque',
  'mail.invited.text': 'You are invited to use fillmycheque to fill in your own cheques. Set up your password to start:',
  'mail.locked.notYou': 'If this wasn\'t you, change your password once you can sign in again, and reply to this email to let the admin know.',
  'mail.locked.ok': 'If this was you, wait a little and try again.',
  'mail.locked.subject': 'Sign-in to your fillmycheque account was paused',
  'mail.locked.text': 'There were several wrong password attempts on your fillmycheque account, so signing in is paused for a while.',
  'mail.openApp': 'Open fillmycheque',
  'mail.pwChanged.notYou': 'If this wasn\'t you, contact the admin by replying to this email.',
  'mail.pwChanged.ok': 'If this was you, there is nothing else to do.',
  'mail.pwChanged.subject': 'Your fillmycheque password was changed',
  'mail.pwChanged.text': 'The password of your fillmycheque account was just changed.',
  // security warning: keep "do not share this code" exactly
  'mail.pwchange.ignore': 'If you did not ask to change your password, do not share this code. Change your password and reply to this email to let the admin know.',
  'mail.pwchange.intro': 'Use this code to confirm your new password:',
  'mail.pwchange.subject': 'Confirm your fillmycheque password change',
  'mail.reset.intro': 'Use this code to reset your password:',
  'mail.reset.subject': 'Your fillmycheque password reset code',
  'mail.setup.intro': 'Use this code to set up your password:',
  'mail.setup.subject': 'Your fillmycheque set-up code',
  'mail.setupLink': 'Set up my password',
  'mail.signin.ignore': 'If you did not try to sign in, you can ignore this email; someone may have typed your email by mistake.',
  'mail.signin.intro': 'Your sign-in code is:',
  'mail.signin.subject': 'Your fillmycheque sign-in code',
  // {note} is the note the admin typed
  'mail.support.note': 'Note from the admin: {note}',
  'mail.support.subject': 'A template in your fillmycheque account was updated',
  'mail.support.test': 'Please test it on plain paper first before printing on a real cheque. You can undo the change from the template list for 30 days.',
  // {templateName} is the template's name; keep the quotation marks around it
  'mail.support.text': 'The admin changed or added a cheque template in your account: "{templateName}".',

  // --- Main app: amount in words ---
  'app.words.applied': 'Applied – the cheque now uses your wording.',
  'app.words.automatic': 'Back to the automatic wording.',
  'app.words.langKept': 'Language changed – your unsaved text is kept. Click ✓ to apply it, or untick to use the automatic words.',
  'app.words.langReset': 'Language changed – the automatic words of this language are used. Your edited wording is kept and comes back in its own language.',
  'app.words.needAmount': 'Enter a valid amount first.',
  'app.words.reset': 'Amount changed – the words went back to automatic. Edit again if needed.',
  'app.words.typeHint': 'Type your wording, then click ✓ (or press Enter) to put it on the cheque.'
});
