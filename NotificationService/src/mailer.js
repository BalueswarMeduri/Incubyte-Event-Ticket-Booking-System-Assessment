import nodemailer from "nodemailer";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

export function createMailerTransporter() {
  const user = process.env.ETHEREAL_USER;
  const pass = process.env.ETHEREAL_PASS;

  if (!user || !pass) {
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.ETHEREAL_HOST || "smtp.ethereal.email",
    port: Number(process.env.ETHEREAL_PORT || 587),
    secure: false,
    auth: { user, pass },
  });
}

export const transporter = createMailerTransporter();
