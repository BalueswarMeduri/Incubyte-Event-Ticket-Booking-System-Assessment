const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(email) {
  return typeof email === "string" && EMAIL_REGEX.test(email.trim());
}

export function normalizeEmail(email) {
  return email.trim().toLowerCase();
}

export function validateRegisterInput({ name, email, password }) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    !isValidEmail(email) ||
    typeof password !== "string" ||
    password.length < 6
  ) {
    return "Valid name, email, and password (min 6 characters) are required";
  }
  return null;
}

export function validateLoginInput({ email, password }) {
  if (!isValidEmail(email) || typeof password !== "string" || !password) {
    return "Valid email and password are required";
  }
  return null;
}

export function resolveRole(key) {
  if (key === undefined) {
    return { role: "user" };
  }
  const expectedKey = process.env.ADMIN_KEY || "admin";
  if (key !== expectedKey) {
    return { error: "Invalid admin key" };
  }
  return { role: "admin" };
}
