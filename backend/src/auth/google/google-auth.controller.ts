import { Controller, ForbiddenException, Get, Header, HttpCode, Logger, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { Session } from 'express-session';
import { GoogleAuthService } from './google-auth.service.js';

function saveSession(session: Session) {
    return new Promise<void>((resolve, reject) => {
        session.save(error => error ? reject(error) : resolve());
    });
}

@Controller('auth/google')
export class GoogleAuthController {
    private readonly logger = new Logger(GoogleAuthController.name);

    constructor(private readonly googleAuth: GoogleAuthService) {}

    @Get()
    @Header('Cache-Control', 'no-store')
    async login(@Req() req: Request, @Res() res: Response) {
        const { attempt, url } = await this.googleAuth.startLogin();
        req.session.googleLoginAttempt = attempt;
        await saveSession(req.session);

        return res.redirect(url);
    }

    @Get('callback')
    @Header('Cache-Control', 'no-store')
    @Header('Referrer-Policy', 'no-referrer')
    async callback(@Req() req: Request, @Res() res: Response) {
        const { state, code, error } = req.query;
        const frontendUrl = this.googleAuth.frontendUrl();
        const attempt = req.session.googleLoginAttempt;

        if (!attempt || state !== attempt.state || Date.now() >= attempt.expiresAt) {
            frontendUrl.searchParams.set('googleAuth', 'expired');
            return res.redirect(frontendUrl.toString());
        }

        delete req.session.googleLoginAttempt;
        await saveSession(req.session);

        if (error === 'access_denied') {
            frontendUrl.searchParams.set('googleAuth', 'denied');
            return res.redirect(frontendUrl.toString());
        }

        if (error || typeof code !== 'string' || !code) {
            frontendUrl.searchParams.set('googleAuth', 'failed');
            return res.redirect(frontendUrl.toString());
        }

        try {
            const user = await this.googleAuth.completeLogin(code, attempt);
            await new Promise<void>((resolve, reject) => {
                req.session.regenerate(error => error ? reject(error) : resolve());
            });
            req.session.googleUser = user;
            await saveSession(req.session);
        } catch {
            this.logger.warn('Google sign-in failed');
            frontendUrl.searchParams.set('googleAuth', 'failed');
        }

        return res.redirect(frontendUrl.toString());
    }

    @Get('me')
    @Header('Cache-Control', 'no-store')
    me(@Req() req: Request) {
        const user = req.session.googleUser;

        return user ? { authenticated: true, user } : { authenticated: false };
    }

    @Post('logout')
    @HttpCode(204)
    @Header('Cache-Control', 'no-store')
    async logout(@Req() req: Request) {
        if (req.get('origin') !== this.googleAuth.frontendUrl().origin) {
            throw new ForbiddenException();
        }

        if (req.session.googleUser || req.session.googleLoginAttempt) {
            delete req.session.googleUser;
            delete req.session.googleLoginAttempt;
            await saveSession(req.session);
        }
    }
}
