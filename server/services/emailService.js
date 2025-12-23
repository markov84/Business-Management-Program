import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

const {
  SMTP_HOST,
  SMTP_PORT,
  SMTP_EMAIL,
  SMTP_PASSWORD,
  FROM_EMAIL,
  FROM_NAME,
  SMTP_USER,
  SMTP_PASS,
  EMAIL_FROM,
  EMAIL_FROM_NAME,
  SMTP_SECURE
} = process.env;

const resolvedUser = SMTP_EMAIL || SMTP_USER;
const resolvedPass = SMTP_PASSWORD || SMTP_PASS;
const resolvedFromEmail = FROM_EMAIL || EMAIL_FROM || resolvedUser;
const resolvedFromName = FROM_NAME || EMAIL_FROM_NAME || 'Business Management System';
const resolvedPort = Number(SMTP_PORT) || 587;
const resolvedSecure = typeof SMTP_SECURE !== 'undefined'
  ? String(SMTP_SECURE).toLowerCase() === 'true'
  : resolvedPort === 465;
const allowSelfSigned = String(process.env.SMTP_ALLOW_SELF_SIGNED || '').toLowerCase() === 'true';

const isEmailConfigured = Boolean(SMTP_HOST && resolvedUser && resolvedPass);
let transporter = null;

if (isEmailConfigured) {
  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port: resolvedPort,
    secure: resolvedSecure,
    auth: {
      user: resolvedUser,
      pass: resolvedPass
    },
    tls: allowSelfSigned ? { rejectUnauthorized: false } : undefined
  });
} else {
  console.warn('Email service is not fully configured. Set SMTP_HOST, SMTP_EMAIL and SMTP_PASSWORD to enable notifications.');
}

export const sendMail = async ({ to, cc, subject, text, html }) => {
  if (!isEmailConfigured || !transporter) {
    console.warn('Attempted to send email but SMTP is not configured.');
    return {
      accepted: [],
      rejected: to
    };
  }

  const recipients = Array.isArray(to) ? to.join(', ') : to;
  const ccRecipients = Array.isArray(cc)
    ? cc.join(', ')
    : (typeof cc === 'string' && cc.trim().length > 0 ? cc.trim() : undefined);

  const fromAddress = resolvedFromEmail;
  const fromName = resolvedFromName;

  return transporter.sendMail({
    from: `${fromName} <${fromAddress}>`,
    to: recipients,
    cc: ccRecipients,
    subject,
    text,
    html
  });
};

export const emailService = {
  isEmailConfigured,
  sendMail
};

export default emailService;
export { isEmailConfigured };
