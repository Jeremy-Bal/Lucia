import type { Request, Response } from 'express';
import { GoogleAuthService } from './google-auth.service.js';
export declare class GoogleAuthController {
    private readonly googleAuth;
    private readonly logger;
    constructor(googleAuth: GoogleAuthService);
    login(req: Request, res: Response): Promise<void>;
    callback(req: Request, res: Response): Promise<void>;
    me(req: Request): {
        authenticated: boolean;
        user: any;
    } | {
        authenticated: boolean;
        user?: undefined;
    };
    logout(req: Request): Promise<void>;
}
