import { IEmailService } from '../../domain/services/IEmailService';
import { ConsoleEmailService } from './ConsoleEmailService';
import { NodemailerEmailService } from './NodemailerEmailService';
import { HttpApiEmailService } from './HttpApiEmailService';

export class EmailServiceFactory {
    private static instance: IEmailService | null = null;

    public static create(): IEmailService {
        if (!this.instance) {
            const provider = (process.env.EMAIL_PROVIDER || 'console').toLowerCase().trim();
            const isProd = process.env.NODE_ENV === 'production';

            if (provider === 'api' || provider === 'http' || provider === 'sambetting' || provider === 'mailq') {
                if (!isProd) console.log('📡 [EmailServiceFactory] Inicializando servicio de correo API REST (HttpApiEmailService)...');
                this.instance = new HttpApiEmailService();
            } else if (provider === 'smtp' || provider === 'nodemailer' || provider === 'gmail') {
                if (!isProd) console.log('📧 [EmailServiceFactory] Inicializando servicio de correo SMTP (NodemailerEmailService)...');
                this.instance = new NodemailerEmailService();
            } else {
                if (!isProd) console.log('📝 [EmailServiceFactory] Inicializando servicio de correo en consola (ConsoleEmailService)...');
                this.instance = new ConsoleEmailService();
            }
        }
        return this.instance;
    }
}
