"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type FieldErrors, type Resolver, type UseFormSetError } from "react-hook-form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { authContent } from "../features/auth/content";
import { loginFormSchema, registerFormSchema, type LoginInput, type RegisterInput } from "../features/auth/schemas";
import type { AuthApiErrorBody } from "../features/auth/types";
import { AuthApiError } from "../features/auth/services/auth-api";
import { useLoginMutation, useRegisterMutation } from "../features/auth/hooks/use-auth";
import { appContent } from "./content";

type AuthMode = "login" | "register";
type FormValues = {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  termsAccepted: boolean;
  remember: boolean;
};

const defaults: FormValues = {
  name: "",
  email: "",
  password: "",
  confirmPassword: "",
  termsAccepted: false,
  remember: false,
};

function applyServerFieldErrors(
  setError: UseFormSetError<FormValues>,
  fields: AuthApiErrorBody["fields"],
) {
  if (!fields) return 0;
  let count = 0;
  for (const [key, message] of Object.entries(fields)) {
    if (["name", "email", "password", "confirmPassword", "termsAccepted"].includes(key)) {
      setError(key as keyof FormValues, { type: "server", message });
      count += 1;
    }
  }
  return count;
}

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const content = authContent;
  const router = useRouter();
  const registering = mode === "register";
  const loginMutation = useLoginMutation();
  const registerMutation = useRegisterMutation();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [created, setCreated] = useState(false);
  const schema = registering ? registerFormSchema : loginFormSchema;
  const form = useForm<FormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<FormValues>,
    defaultValues: defaults,
    mode: "onSubmit",
  });
  const password = useWatch({ control: form.control, name: "password" }) ?? "";
  const longEnough = password.length >= 8;
  const hasRequirement = /[0-9!@#$%^&*(),.?":{}|<>_\-+=]/.test(password);
  const busy = loginMutation.isPending || registerMutation.isPending;

  async function submit(values: FormValues) {
    try {
      if (registering) {
        const input: RegisterInput = {
          name: values.name,
          email: values.email,
          password: values.password,
          termsAccepted: true,
        };
        await registerMutation.mutateAsync(input);
        form.reset(defaults);
        setCreated(true);
        toast.success(content.alerts.created);
        return;
      }

      const input: LoginInput = {
        email: values.email,
        password: values.password,
        remember: values.remember,
      };
      const user = await loginMutation.mutateAsync(input);
      if (user.role === "Super Admin") router.replace("/admin/users");
      else router.replace("/pages");
    } catch (error) {
      const apiError = error instanceof AuthApiError ? error : undefined;
      if (apiError?.code === "EMAIL_EXISTS" && registering) {
        const message = content.errors.duplicateEmail(values.email);
        form.setError("email", { type: "server", message });
        toast.error(message);
      } else if (apiError?.status === 401 && !registering) {
        form.setError("email", { type: "server", message: content.alerts.invalidCredentials });
        form.setError("password", { type: "server", message: content.alerts.invalidCredentials });
        toast.error(content.alerts.invalidCredentialsPreserved);
      } else {
        const fieldCount = applyServerFieldErrors(form.setError, apiError?.fields);
        if (fieldCount > 0) toast.error(content.errors.validationSummary(fieldCount));
        else if (apiError?.status === 403) toast.warning(content.alerts.deactivated);
        else if (apiError?.status === 0) toast.error(content.alerts.networkError);
        else toast.error(content.alerts.requestFailed);
      }
    } finally {
      loginMutation.reset();
      registerMutation.reset();
    }
  }

  function onInvalid(errors: FieldErrors<FormValues>) {
    const count = Object.keys(errors).length;
    if (registering && count > 0) toast.error(content.errors.validationSummary(count));
  }

  const inputClass = (name: keyof FormValues) => `auth-input${form.formState.errors[name] ? " has-error" : ""}`;
  const errorText = (name: keyof FormValues) => form.formState.errors[name]?.message;
  const passwordField = (
    name: "password" | "confirmPassword",
    label: string,
    autocomplete: string,
    visible: boolean,
    toggle: () => void,
  ) => (
    <div className="auth-field">
      <label htmlFor={name}>{label}</label>
      <div className="auth-password-wrap">
        <input
          id={name}
          className={inputClass(name)}
          type={visible ? "text" : "password"}
          autoComplete={autocomplete}
          required
          aria-invalid={Boolean(form.formState.errors[name])}
          aria-describedby={errorText(name) ? `${name}-error` : undefined}
          {...form.register(name)}
        />
        <button
          type="button"
          className="visibility-button"
          data-visible={visible}
          aria-label={content.passwordVisibility}
          aria-pressed={visible}
          onClick={toggle}
        >
          <span aria-hidden="true">{visible ? "visibility_off" : "visibility"}</span>
        </button>
      </div>
      {errorText(name) && <p className="field-error" id={`${name}-error`}>{errorText(name)}</p>}
    </div>
  );

  return (
    <main className="auth-page">
      <div className="auth-content">
        <section className="auth-card" aria-labelledby="auth-title">
          <div className="mb-6 flex items-center gap-4">
            <span className="size-12 shrink-0">
              <span className="brand-mark auth-brand-mark h-full w-full" aria-hidden="true">{appContent.brand.charAt(0).toUpperCase()}</span>
            </span>
            <div className="auth-heading min-w-0">
              <h1 id="auth-title">{registering ? content.headings.register : content.headings.login}</h1>
              <p>{registering ? content.descriptions.register : content.descriptions.login}</p>
            </div>
          </div>
          {!created ? (
            <form noValidate onSubmit={form.handleSubmit(submit, onInvalid)}>
              {registering && (
                <div className="auth-field">
                  <label htmlFor="name">{content.fields.name}</label>
                  <input
                    id="name"
                    className={inputClass("name")}
                    type="text"
                    autoComplete="name"
                    required
                    aria-invalid={Boolean(form.formState.errors.name)}
                    aria-describedby={errorText("name") ? "name-error" : undefined}
                    {...form.register("name")}
                  />
                  {errorText("name") && <p className="field-error" id="name-error">{errorText("name")}</p>}
                </div>
              )}
              <div className="auth-field">
                <label htmlFor="email">{content.fields.email}</label>
                <input
                  id="email"
                  className={inputClass("email")}
                  type="email"
                  autoComplete="email"
                  required
                  aria-invalid={Boolean(form.formState.errors.email)}
                  aria-describedby={errorText("email") ? "email-error" : undefined}
                  {...form.register("email")}
                />
                {errorText("email") && <p className="field-error" id="email-error">{errorText("email")}</p>}
              </div>
              {passwordField("password", content.fields.password, registering ? "new-password" : "current-password", showPassword, () => setShowPassword((visible) => !visible))}
              {registering && (
                <div className="requirements" aria-live="polite">
                  <p className={longEnough ? "met" : ""}><span aria-hidden="true" data-met={longEnough} />{content.requirementLength}</p>
                  <p className={hasRequirement ? "met" : ""}><span aria-hidden="true" data-met={hasRequirement} />{content.requirementNumber}</p>
                </div>
              )}
              {!registering && (
                <div className="remember-row">
                  <label className="check-label">
                    <input type="checkbox" {...form.register("remember")} />
                    {content.remember}
                  </label>
                </div>
              )}
              {registering && (
                <>
                  {passwordField("confirmPassword", content.fields.confirmPassword, "new-password", showConfirm, () => setShowConfirm((visible) => !visible))}
                  <div className="terms-field">
                    <label className="check-label">
                      <input
                        type="checkbox"
                        aria-invalid={Boolean(form.formState.errors.termsAccepted)}
                        aria-describedby={errorText("termsAccepted") ? "termsAccepted-error" : undefined}
                        {...form.register("termsAccepted")}
                      />
                      {content.terms(appContent.brand)}
                    </label>
                    {errorText("termsAccepted") && <p className="field-error" id="termsAccepted-error">{errorText("termsAccepted")}</p>}
                  </div>
                </>
              )}
              <button className="auth-submit" type="submit" disabled={busy}>
                {busy && <span className="spinner" aria-hidden="true" />}
                {busy
                  ? registering ? content.actions.creatingAccount : content.actions.signingIn
                  : registering ? content.actions.createAccount : content.actions.signIn}
              </button>
            </form>
          ) : (
            <p className="auth-success" role="status">{content.alerts.created}</p>
          )}
          <p className="auth-switch">
            {registering ? content.links.existingAccount : content.links.newAccount}{" "}
            <Link href={registering ? "/login" : "/register"}>
              {registering ? content.links.signIn : content.links.createAccount}
            </Link>
          </p>
        </section>
        <footer className="auth-footer">{appContent.brand} <span>·</span> {content.footer}</footer>
      </div>
    </main>
  );
}
