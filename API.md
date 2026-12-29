# EdusyncApp — Central API Reference

This document is the central reference for all HTTP APIs, service wrappers, authentication flows, and error handling in `EdusyncApp`.

---

## 1. Base URLs, Auth Flow, Token Refresh, Common Headers & Error Format

### Base URLs
| Service | Base URL | Defined In |
|---|---|---|
| **Primary Campus / Staff / Student WCF Services** | `https://appservlive.unicampus.in` | `src/api/client.ts` |
| **Mobile Service Fallback (Business Rules)** | `https://mservice.unicampus.in` | `src/api/studentPortal.ts` |
| **Payment Gateway (CloudPGPayService)** | `https://ucpayprod.unicampus.in` | `src/api/studentPortal.ts` |
| **Live Bus GPS Tracking (NextMyles)** | `https://live.nextmyles.com/api` | `src/api/transport.ts` |

### Auth Flow
1. **Profile Discovery (`GET /GetUsersListByNo/`)**: User enters mobile number; app fetches all linked profiles (`UniCampusProfile[]`) and academic year (`GET /GetAcyears/`).
2. **Sign-In (2 modes)**:
   - **OTP Login**: `GET /GenerateOTP/` → `GET /SAdminValidateOTP/`.
   - **Password Login**: `GET /IntiateLogin/` returns challenge `JsessionId` → client computes `securedpwd = SHA256(password)` (Base64) and `sessionwithsecpwd = SHA256(challenge + securedpwd)` (Base64) → `GET /AppStudentLogin/`.
3. **Session Creation**: `createSession()` parses `Table1[0].status` (`Sucess::<moduleId>::<userType>...`), enriches profile via `GET /GetUserProfile/`, merges sibling/teacher profiles, and saves `token_<sessionId>_<userId>` into secure storage (`unicampus_auth_token`).
4. **NextMyles GPS Auth**: Separate session/Basic Auth using `NxtEmail` & `NxtPassword` from `GetUserProfile/` against `POST https://live.nextmyles.com/api/session`.

### Token Refresh
- **Not implemented** for WCF services (`appservlive.unicampus.in` / `ucpayprod.unicampus.in`). WCF endpoints rely on query/header identity parameters (`UserId`, `PartnerID`, `AcademicYearID`) rather than Bearer tokens.
- On HTTP `401`, `apiClient` deletes `unicampus_auth_token` and invokes `logoutCallback` (`RootNavigator.tsx`) to return the user to the login screen.
- For **NextMyles GPS** (`transport.ts`), a `401` on `/positions` clears `signedIn = false`, re-authenticates via `POST /session`, and retries once.

### Common Headers
- **Default (`apiClient`)**: `Content-Type: application/json`, `Accept: application/json`.
- **Bearer Token Rule**: `Authorization: Bearer <token>` is attached **only** if the URL does **not** contain `.svc`, `ucpay`, or `campusservice` (effectively skipped for all WCF/payment endpoints).
- **File Uploads (`UploadAttachment`, `PrepareNewNotice`)**: Override `Content-Type` with file MIME type (e.g., `image/jpeg`, `application/octet-stream`) or `multipart/form-data`. `PrepareNewNotice` passes all metadata in custom HTTP headers.
- **NextMyles**: `POST /session` uses `application/x-www-form-urlencoded`; `GET /positions` uses `Accept: application/json` + `withCredentials: true` (or HTTP Basic Auth fallback).

### Error Format & Handling
- **WCF Double-Serialized JSON**: `parseWcfResponse()` strips `\u00a0`, fixes malformed `: ]` empty arrays to `: []`, and runs `JSON.parse` up to twice.
- **Error Extraction (`parseApiError`)**:
  1. Checks string responses for `The exception message is '...'`, or strips HTML tags (`< 200` chars).
  2. Checks `data.message` / `data.error`.
  3. Maps HTTP `401`, `403`, `404`, `500` and Axios `ECONNABORTED` / `ERR_NETWORK` to friendly strings.
- **Note**: Many WCF `GET` endpoints return HTTP `200` with an application-level status string inside `Table1[0].status` (e.g., `"Sucess::..."`, `"password changed successfully"`).

---

## 2. Role Access Matrix

| Role | Modules Accessible |
|---|---|
| **Public (Unauthenticated)** | Auth (Profile Lookup, Academic Year, OTP Login, Password Login, Forgot Password) |
| **Student / Parent** | Profile, Attendance, Homework, Notices, Timetable, Exams & Marks, CCE Term Report, Fees & Online Payment, Events, Parent Requests, Bus Tracking & History, Student Analytics |
| **Teacher / Staff / Admin** | Profile, Class/Section/Student Lists, Daily Attendance Marking, Homework Management, Staff Leave Management, Exam Marks Entry, Notices Publishing, Class-wise Fee Dues, Daily Fee Collection, Teacher Messages, Bus Fleet Tracking, Partner Analytics |
| **Driver (`account_type === 'DRIVER'`)** | Driver Transport (Routes, Ordered Stops, Stop Student Roster) |

---

## 3. Auth & Account Module (`src/api/auth.ts`)

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/campusservice/campusservice.svc/GetUsersListByNo/` | `GET` | Public | Fetch profiles linked to mobile number |
| `/campusservice/campusservice.svc/GetAcyears/` | `GET` | Public / All | Fetch current academic year for partner |
| `/campusservice/campusservice.svc/GenerateOTP/` | `GET` | Public | Send OTP to registered mobile |
| `/campusservice/campusservice.svc/SAdminValidateOTP/` | `GET` | Public | Validate OTP and start session |
| `/campusservice/campusservice.svc/IntiateLogin/` | `GET` | Public / Signed-in | Fetch login challenge (`JsessionId`) |
| `/campusservice/campusservice.svc/AppStudentLogin/` | `GET` | Public | Sign in with challenge-salted SHA-256 password |
| `/campusservice/campusservice.svc/ValidateOTP/` | `GET` | Public | Verify OTP in forgot-password flow |
| `/campusservice/campusservice.svc/FGTPwdChange/` | `GET` | Public | Set new password after OTP verification |
| `/campusservice/campusservice.svc/ChangeLogin/` | `GET` | Student/Parent, Teacher/Staff | Change password for signed-in user |

- **`fetchUserProfiles(mobileNo)`**: Query `{ MobileNo }`. Returns `UniCampusProfile[]` from `data.Table`. Throws `Error(parseApiError)`. Used in `LoginScreen.tsx`.
- **`fetchAcademicYear(partnerId)`**: Query `{ PartnerID }`. Returns `UniCampusAcademicYear | null` (`IsCurrent === 'yes'`). Swallows errors (`null`). Used in `LoginScreen.tsx`, `TimetableScreen.tsx`, `authStore.ts`, `studentPortal.ts`.
- **`generateOTP(userid, partnerId, partnerName, acYearId)`**: Query `{ userid, PartnerId, PartnerName, AcYearID }`. Returns `{ status, RequestId }` from `Table1[0]`. Throws on non-success. Used in `LoginScreen.tsx`, `ForgotPasswordScreen.tsx`.
- **`validateOTPAndLogin(request, acYearId, profile, allProfiles?)`**: Query `{ userid, PartnerId, RequestId, OTPPassWord }`. Calls `createSession()` + `GetUserProfile/`. Returns `Session`. Used in `LoginScreen.tsx`.
- **`signInWithPassword(password, academicYearId, profile, allProfiles)`**: Calls `IntiateLogin/` (`{ PartnerID, UserId, acdemicId }`) then `AppStudentLogin/` (`{ userId, sessionwithsecpwd, securedpwd, partnerId, AcYearID, DeviceId }`). Throws if `"first login"` or declined. Used in `LoginScreen.tsx`.
- **`verifyPasswordResetCode(profile, requestId, code)`**: Query `{ userid, PartnerId, RequestId, OTPPassWord }`. Resolves `void` on `success`/`sucess`. Used in `ForgotPasswordScreen.tsx`.
- **`setPasswordAfterVerification(profile, requestId, password)`**: Query `{ userid, PartnerId, RequestId, newpassWord }`. Resolves `void` on `'password changed successfully'`. Used in `ForgotPasswordScreen.tsx`.
- **`changeAccountPassword(user, current, next)`**: Calls `IntiateLogin/` then `ChangeLogin/` (`{ userId, ovalsessionwithsecpwd, ovalsecuredpwd, nvalsecuredpwd, nvalsessionwithsecpwd, partnerId, AcYearID }`). Used in `ChangePasswordScreen.tsx`.
- **`logout()`**: Clears `TOKEN_KEY` from local storage. Used in `StudentDashboardScreen.tsx`, `TeacherDashboardScreen.tsx`, `ProfileScreen.tsx`.

---

## 4. Profile Module (`src/api/profile.ts`)

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/campusservice/campusservice.svc/GetUserProfile/` | `GET` | Student/Parent, Teacher/Staff | Fetch user profile, siblings, children |
| `/campusservice/campusservice.svc/UploadAttachment/{uploadPath}/campus/PI` | `POST` | Student/Parent, Teacher/Staff | Upload user profile photo |

- **`fetchUserProfile(userId, partnerId, academicId)`**: Query `{ UserId, partnerId, acdemicId }`. Returns `{ profile, siblings, children }` from `Table1`/`Table`, `Table2`, `Table3`. Used in `auth.ts`, `authStore.ts`, `ProfileScreen.tsx`, `TimetableScreen.tsx`.
- **`uploadUserProfilePhoto(params)`**: `POST` raw `Blob` to `/UploadAttachment/profile_{userId}_{cleanName}_{partnerId}_{acYearId}.{ext}/campus/PI`. Inner network errors are logged and swallowed, returning `{ photoUrl: params.file.uri }`. Used in `ProfileScreen.tsx`.

---

## 5. Student & Parent Module (`src/api/studentPortal.ts`)

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/campusservice/campusservice.svc/LoadAttendance/` | `GET` | Student/Parent | Monthly student attendance |
| `/campusservice/campusservice.svc/LoadFeedBacks/` | `GET` | Student/Parent | Fetch parent requests/feedback |
| `/campusservice/campusservice.svc/AddAppFeedBacks/` | `GET` | Student/Parent | Submit parent request/feedback |
| `/campusservice/campusservice.svc/LoadScheduleExams/` | `GET` | Student/Parent | Fetch scheduled exams |
| `/campusservice/campusservice.svc/ViewCCEExamSchedule/` | `GET` | Student/Parent | Exam timetable (primary) |
| `/campusservice/campusservice.svc/ViewScheduleExams/` | `GET` | Student/Parent | Exam timetable (fallback 1) |
| `/campusservice/campusservice.svc/examWiseSubjects/` | `GET` | Student/Parent | Exam timetable (fallback 2) |
| `/campusservice/campusservice.svc/ViewExamMarks/` | `GET` | Student/Parent | Student exam marks (primary) |
| `/campusservice/campusservice.svc/BasicProgressReportData/` | `GET` | Student/Parent | Student exam marks (fallback) |
| `/campusservice/campusservice.svc/CCETerms/` | `GET` | Student/Parent | Fetch CCE terms |
| `/campusservice/campusservice.svc/CCETermReport/` | `GET` | Student/Parent | Fetch CCE term report card |
| `/studentservice/StudentService.svc/GetStudentAllTaskNotices/` | `GET` | Student/Parent | Student homework (`H`) & notices (`N`) |
| `/studentservice/StudentService.svc/GetAllTasksStudent/` | `GET` | Student/Parent | Student homework (fallback) |
| `/campusservice/campusservice.svc/LoadTimeTable/` | `GET` | Student/Parent, Teacher/Staff | Weekly class timetable |
| `/campusservice/campusservice.svc/LoadEvents/` | `GET` | Student/Parent | School events & gallery |

- **`fetchStudentAttendance`**: Query `{ UserId, PartnerID, acdemicId, Month, Year }`. Used in `StudentAttendanceScreen.tsx`, `AnalyticsScreen.tsx`.
- **`fetchParentRequests`**: Query `{ userid, partnerid, acyrid }`. Used in `StudentMessagesScreen.tsx`.
- **`submitParentRequest`**: Query `{ userid, partnerid, acyrid, subject, Description }`. Used in `StudentMessagesScreen.tsx`.
- **`fetchStudentExams`**: Query `{ ClassId, PartnerID, acdemicId }`. Used in `StudentMarksScreen.tsx`, `AnalyticsScreen.tsx`.
- **`fetchStudentExamSchedule` (alias `fetchCCEExamSchedule`)**: Primary `ViewCCEExamSchedule/` → `ViewScheduleExams/` → `examWiseSubjects/`. Swallows errors (`[]`). Used in `StudentMarksScreen.tsx`.
- **`fetchStudentExamMarks` & `fetchBasicProgressReport`**: Primary `ViewExamMarks/` → fallback `BasicProgressReportData/`. Swallows errors (`null`). Used in `StudentMarksScreen.tsx`, `AnalyticsScreen.tsx`.
- **`fetchCCETerms` & `fetchCCETermReport`**: Used in `TermReportScreen.tsx`. Swallows errors (`[]` / `null`).
- **`fetchStudentHomework`**: Primary `GetStudentAllTaskNotices/` (`TaskOrNotice: 'H'`) → fallback `GetAllTasksStudent/`. Used in `StudentHomeworkScreen.tsx`, `notificationService.ts`.
- **`fetchStudentNotices`**: `GetStudentAllTaskNotices/` (`TaskOrNotice: 'N'`). Used in `StudentNoticesScreen.tsx`, `notificationService.ts`.
- **`fetchStudentTimetable`**: `LoadTimeTable/` (`ClassId, SectionId, PartnerID, acdemicId, date`). Fans out Mon–Sat if only 1 day returned. Used in `TimetableScreen.tsx`.
- **`fetchSchoolEvents`**: `LoadEvents/` (`PartnerID, acyrid`). Used in `StudentEventsScreen.tsx`, `notificationService.ts`.

---

## 6. Fees & Online Payments Module (`src/api/studentPortal.ts` & `src/api/teacherPortal.ts`)

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/campusservice/campusservice.svc/LoadFeeDueDetailsByAdmNo/` | `GET` | Student/Parent | Pending fee dues by admission no |
| `/campusservice/campusservice.svc/GetFeeDues/` | `GET` | Student/Parent | Pending fee dues by user ID (fallback) |
| `/campusservice/campusservice.svc/PaymentHistoryByAdmNo/` | `GET` | Student/Parent | Fee payment receipts by admission no |
| `/campusservice/campusservice.svc/GetFeePayments/` | `GET` | Student/Parent | Fee payment receipts by user ID (fallback) |
| `/campusservice/campusservice.svc/GetIECONBusinessRules/` | `GET` | Student/Parent | Payment gateway config (`pgmid`, `pgtypes`) |
| `https://mservice.unicampus.in/MobileCampusService.svc/GetIECONBusinessRules/` | `GET` | Student/Parent | Payment gateway config (fallback) |
| `https://ucpayprod.unicampus.in/CloudPGPayService.svc/SaveGatewayFeePaymentDetailsByPG/` | `GET` | Student/Parent | Initiate Paytm / fallback PG payment |
| `https://ucpayprod.unicampus.in/CloudPGPayService.svc/SaveGatewayFeePaymentDetailsbyGenericPGMID/` | `GET` | Student/Parent | Initiate Generic (Easebuzz/1Pay) PG payment |
| `/campusservice/campusservice.svc/ClassWiseFeeDues/` | `GET` | Teacher/Staff/Admin | Class-wise student fee dues |
| `/campusservice/campusservice.svc/GetDailyFeeCollectionExpenses/` | `GET` | Teacher/Staff/Admin | Daily fee collection & expenses |

- **`fetchStudentFeeDues`** & **`fetchStudentFeePayments`**: Used in `StudentFeesScreen.tsx` (and `fetchStudentFeeDues` in `AnalyticsScreen.tsx`). Swallow errors (`[]`).
- **`fetchBusinessRules`** & **`initiateGatewayPayment`**: Used in `StudentFeesScreen.tsx`. `initiateGatewayPayment` signs payload with SHA-256 Base64 `signature`.
- **`fetchClassWiseFeeDues`**: Used in `FeesScreen.tsx`. Swallows errors (`[]`).
- **`fetchDailyFeeExpenses`**: Used in `PaymentHistoryScreen.tsx`. Swallows errors (`[]`).

---

## 7. Teacher & Staff Module (`src/api/teacherPortal.ts` & `src/api/attendance.ts`)

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/campusservice/campusservice.svc/LoadClasses/` | `GET` | Teacher/Staff/Admin | List school classes |
| `/campusservice/campusservice.svc/GetSectionsbyAcademicYear/` | `GET` | Teacher/Staff/Admin | List sections for class |
| `/campusservice/campusservice.svc/GetStudentByClass/` | `GET` | Teacher/Staff/Admin | List students in class/section |
| `/campusservice/campusservice.svc/GetMarkAbsentStudents/` | `GET` | Teacher/Staff/Admin | Get absent student IDs for date |
| `/campusservice/campusservice.svc/MarkAllAbsentAttendance/` | `GET` | Teacher/Staff/Admin | Submit absent student IDs |
| `/campusservice/campusservice.svc/GetHomeWorkDetails/` | `GET` | Teacher/Staff/Admin | List teacher homework tasks |
| `/campusservice/campusservice.svc/GetFacultySubjects/` | `GET` | Teacher/Staff/Admin | List subjects taught by faculty |
| `/campusservice/campusservice.svc/InsertORUpdateTask/` | `GET` | Teacher/Staff/Admin | Create/update homework task |
| `/campusservice/campusservice.svc/UploadAttachment/{...}/PI` | `POST` | Teacher/Staff/Admin | Upload homework attachment |
| `/campusservice/campusservice.svc/DeleteHomework/` | `GET` | Teacher/Staff/Admin | Delete homework task |
| `/staffservice/StaffService.svc/GetEmployeeLeaveTypes/` | `GET` | Teacher/Staff/Admin | Fetch staff leave types & balances |
| `/staffservice/StaffService.svc/GetEmployeeLeaves/` | `GET` | Teacher/Staff/Admin | Fetch staff leave history |
| `/staffservice/StaffService.svc/SaveEmployeeLeave/` | `GET` | Teacher/Staff/Admin | Submit staff leave request |
| `/staffservice/StaffService.svc/RemoveEmployeeLeave/` | `GET` | Teacher/Staff/Admin | Cancel staff leave request |
| `/campusservice/campusservice.svc/LoadScheduleExams/` | `GET` | Teacher/Staff/Admin | List scheduled exams |
| `/campusservice/campusservice.svc/examWiseSubjects/` | `GET` | Teacher/Staff/Admin | List subjects for exam |
| `/campusservice/campusservice.svc/getStudentMarksSubjectWise/` | `GET` | Teacher/Staff/Admin | Fetch student marks for subject |
| `/campusservice/campusservice.svc/updateExamMarks/` | `GET` | Teacher/Staff/Admin | Update marks for one student |
| `/studentservice/StudentService.svc/GetStudentAllTaskNotices/` | `GET` | Teacher/Staff/Admin | List staff/school notices |
| `/studentservice/StudentService.svc/PrepareNewNotice` | `POST` | Teacher/Staff/Admin | Publish notice + optional attachment |
| `/campusservice/campusservice.svc/LoadMsgs/` | `GET` | Teacher/Staff/Admin | Fetch teacher-parent messages |

- **Attendance Wrappers (`src/api/attendance.ts`)**: `getClasses()`, `getSections()`, `getStudentsForAttendance()`, `submitAttendance()` wrap `teacherPortal.ts` functions for `AttendanceHomeScreen.tsx` and `AttendanceReviewScreen.tsx`.
- **Other Callers**: `ExaminationsScreen.tsx`, `MarksUpdateScreen.tsx`, `StudentListScreen.tsx`, `TeacherHomeworkScreen.tsx`, `ApplyLeaveScreen.tsx`, `NotificationsScreen.tsx`, `MessagesScreen.tsx`.

---

## 8. Bus Tracking & Driver Transport Module (`src/api/transport.ts`)

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/campusservice/campusservice.svc/GetUserProfile/` | `GET` | Student/Parent, Teacher/Staff | Read assigned bus & NextMyles credentials |
| `/campusservice/campusservice.svc/GetGPSVehicleList/` | `GET` | Teacher/Staff/Admin | Fetch full bus fleet (`allowFleet = true`) |
| `https://live.nextmyles.com/api/session` | `POST` | Student/Parent, Teacher/Staff | Authenticate with NextMyles GPS |
| `https://live.nextmyles.com/api/positions` | `GET` | Student/Parent, Teacher/Staff | Fetch live/historical GPS positions |
| `/campusservice/campusservice.svc/GetRoutesList/` | `GET` | Driver (`DRIVER`) | List bus routes |
| `/campusservice/campusservice.svc/GetLocationsByRouteId/` | `GET` | Driver (`DRIVER`) | List ordered stops for route |
| `/campusservice/campusservice.svc/GetStudentsDetails/` | `GET` | Driver (`DRIVER`) | List student names at stop |

- **Live Tracking (`BusMapScreen.tsx`)**: Calls `loadTransport(user, allowFleet, signal)` and polls NextMyles `getPositions()` every `3000 ms`, segmenting trips with `findBusTrips()`, `metersBetween()`, and `formatTripDuration()`.
- **Driver Portal (`DriverTransportScreen.tsx`)**: Calls `loadDriverRoutes()`, `loadDriverStops()`, and `loadStopRoster()`. All three require `user.account_type === 'DRIVER'`.

---

## 9. Analytics Module (`src/api/studentPortal.ts`)

| Endpoint | Method | Role | Purpose |
|---|---|---|---|
| `/campusservice/campusservice.svc/GetAnalyticsForIndividualPartner/` | `GET` | Teacher/Staff/Admin | Fetch partner-wide attendance, fee, expense & admission analytics |

- **`fetchPartnerAnalytics(partnerId, academicYearId)`**: Query `{ PartnerID, AcademicYearId }`. Used in `AnalyticsScreen.tsx` when `!isStudent`.

---

## 10. TODOs (Unclear / Unverified Behavior)

1. **TODO (Server-side WCF error payloads)**: Exact backend error schema for `GenerateOTP`, `SAdminValidateOTP`, `AppStudentLogin`, `FGTPwdChange`, `ChangeLogin`, and `PrepareNewNotice` is not typed in the codebase; only `Table1[0].status` string matching is observed.
2. **TODO (Gateway callback/verification)**: `initiateGatewayPayment` returns `callbackurl` and gateway tokens, but no backend payment-verification/status-polling endpoint is defined in `src/api/`.
3. **TODO (Teacher message reply)**: `fetchTeacherMessages` (`LoadMsgs/`) only reads messages; no reply/send endpoint exists for teachers in `src/api/teacherPortal.ts`.
4. **TODO (`UploadAttachment` response contract)**: Neither `uploadUserProfilePhoto` nor `submitTeacherHomework` parses or validates the response body of `POST /UploadAttachment/...` (both swallow errors).

---

## 11. Findings (Dead, Duplicate, and Risky APIs)

### Dead / Unused Exports Outside `src/api/`
- `fetchBasicProgressReport` (`studentPortal.ts`): Only called internally as a fallback by `fetchStudentExamMarks`.
- `fetchStudentExamSchedule` (`studentPortal.ts`): Only called externally via its `fetchCCEExamSchedule` alias.
- `fetchAbsentStudentIds` & `submitTeacherAttendance` (`teacherPortal.ts`): Only called via `src/api/attendance.ts`.
- `isMoving` and 7 constants (`LOOK_BACK_HOURS`, `GAP_ENDS_TRIP_MS`, `STOP_ENDS_TRIP_MS`, `IN_PROGRESS_MS`, `MIN_TRIP_METERS`, `MIN_TRIP_MS`, `MOVING_SPEED_KMH`) in `transport.ts`: Not imported outside `transport.ts`.

### Duplicate / Overlapping Endpoints & Helpers
- `GetUserProfile/`: Called in both `src/api/profile.ts` (`fetchUserProfile`) and `src/api/transport.ts` (`loadTransport`).
- `LoadScheduleExams/`: Called in both `src/api/studentPortal.ts` (`fetchStudentExams`) and `src/api/teacherPortal.ts` (`fetchTeacherExams`).
- `examWiseSubjects/`: Called in both `src/api/studentPortal.ts` (`fetchStudentExamSchedule` fallback 2) and `src/api/teacherPortal.ts` (`fetchExamSubjects`).
- `UploadAttachment/`: Implemented separately in `src/api/profile.ts` (`uploadUserProfilePhoto`) and `src/api/teacherPortal.ts` (`submitTeacherHomework`).
- **Duplicate WCF parsers**: `parseWcfResponse` in `client.ts`, private `parseWcfResponse` in `auth.ts`, and private `parseWcfResponseTeacher` in `teacherPortal.ts` (even though `teacherPortal.ts` imports `parseWcfResponse` from `./client`).

### Risky Patterns
- **Plaintext password in GET query params**: `setPasswordAfterVerification` (`auth.ts`) sends `newpassWord` in plaintext URL query parameters to `GET /FGTPwdChange/`.
- **Plaintext GPS credentials & Basic Auth**: `loadTransport` (`transport.ts`) receives `NxtEmail` and `NxtPassword` from `GetUserProfile/` and sends them to `live.nextmyles.com/api/session` or via HTTP Basic Auth on `/positions`.
- **State-changing operations over HTTP `GET`**: Login, OTP validation, password reset/change, attendance submission, homework create/delete, leave submit/cancel, marks update, and payment initiation all use `GET` requests with query parameters.
- **Bearer token skipped for all WCF/payment calls**: `client.ts` omits `Authorization: Bearer` whenever the URL contains `.svc`, `ucpay`, or `campusservice`.
- **Silent error swallowing / false success**: `uploadUserProfilePhoto` (`profile.ts`) and `submitTeacherHomework` (`teacherPortal.ts`) catch upload errors and still return success; 15+ read functions swallow errors and return `[]`, `null`, or `{}`.
- **Hardcoded fallback PII**: `initiateGatewayPayment` (`studentPortal.ts`) substitutes `'9999999999'` and `'abc@gmail.com'` when student mobile/email are missing.
- **Non-atomic N+1 marks update**: `updateStudentExamMarks` (`teacherPortal.ts`) sends one `GET /updateExamMarks/` per student sequentially; partial failures leave marks partially saved.
