import 'express-session';

declare module 'express-session' {
    interface SessionData {
        googleLoginAttempt?: GoogleLoginAttempt;
        googleUser?: GoogleUser;
    }
}
