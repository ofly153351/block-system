import { z } from "zod";
import { authContent } from "./content";

const emailSchema = z
  .string()
  .trim()
  .max(254, { error: authContent.errors.emailTooLong })
  .email({ error: authContent.errors.emailInvalid })
  .transform((email) => email.toLowerCase());

const passwordLengthSchema = z
  .string()
  .min(8, { error: authContent.errors.passwordTooShort })
  .max(72, { error: authContent.errors.passwordTooLong })
  .refine((password) => new TextEncoder().encode(password).byteLength <= 72, {
    error: authContent.errors.passwordTooLongBytes,
  });

const passwordSchema = passwordLengthSchema.regex(/[0-9!@#$%^&*(),.?":{}|<>_\-+=]/, {
  error: authContent.errors.passwordComplexity,
});

export const registerSchema = z
  .object({
    name: z.string().trim().min(1, { error: authContent.errors.nameRequired }).max(100, { error: authContent.errors.nameTooLong }),
    email: emailSchema,
    password: passwordSchema,
    termsAccepted: z.literal(true),
  })
  .strict();

export const loginSchema = z
  .object({
    identifier: z.string().trim().min(1, { error: authContent.errors.identifierRequired }).max(254, { error: authContent.errors.identifierTooLong }),
    password: passwordLengthSchema,
    remember: z.boolean().optional().default(false),
  })
  .strict();

export const createManagedUserSchema = z.object({
  name: z.string().trim().min(1, { error: authContent.errors.managedNameRequired }).max(100, { error: authContent.errors.managedNameTooLong }),
  username: z.string().trim().min(1, { error: authContent.errors.managedUsernameRequired }).min(3, { error: authContent.errors.managedUsernameInvalid }).max(30, { error: authContent.errors.managedUsernameInvalid })
    .regex(/^[a-zA-Z0-9._-]+$/, { error: authContent.errors.managedUsernameInvalid })
    .transform((username) => username.toLowerCase()),
  email: emailSchema,
  password: passwordSchema,
  role: z.enum(["user", "superadmin", "editor", "viewer"]),
}).strict();

export const loginFormSchema = z.object({
  identifier: z.string().trim().min(1, { error: authContent.errors.identifierRequired }).max(254, { error: authContent.errors.identifierTooLong }),
  password: passwordLengthSchema,
  remember: z.boolean(),
});

export const registerFormSchema = z
  .object({
    name: z.string().trim().min(1, { error: authContent.errors.nameRequired }).max(100, { error: authContent.errors.nameTooLong }),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
    termsAccepted: z.boolean().refine((accepted) => accepted, {
      error: authContent.errors.termsRequired,
    }),
  })
  .superRefine((values, context) => {
    if (values.password !== values.confirmPassword) {
      context.addIssue({
        code: "custom",
        path: ["confirmPassword"],
        message: authContent.errors.passwordMismatch,
      });
    }
  });

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type CreateManagedUserInput = z.infer<typeof createManagedUserSchema>;
export type LoginFormValues = z.infer<typeof loginFormSchema>;
export type RegisterFormValues = z.infer<typeof registerFormSchema>;
