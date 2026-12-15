"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type FieldErrors, type Resolver, type UseFormSetError } from "react-hook-form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { authContent } from "../../features/auth/content";
import { loginFormSchema, registerFormSchema, type LoginInput, type RegisterInput } from "../../features/auth/schemas";
import type { AuthApiErrorBody, AuthFormValues } from "../../features/auth/types";
import { AuthApiError } from "../../features/auth/services/auth-api";
import { useLoginMutation, useRegisterMutation } from "../../features/auth/hooks/use-auth";
import { appContent } from "../../app/content";
import { rolePagesPath } from "../../features/auth/role-routes";

type AuthMode = "login" | "register";

const defaults: AuthFormValues = {
  name: "",
  email: "",
  identifier: "",
  password: "",
  confirmPassword: "",
  termsAccepted: false,
  remember: false,
};

function applyServerFieldErrors(
  setError: UseFormSetError<AuthFormValues>,
  fields: AuthApiErrorBody["fields"],
) {
  if (!fields) return 0;
  let count = 0;
  for (const [key, message] of Object.entries(fields)) {
    if (["name", "email", "identifier", "password", "confirmPassword", "termsAccepted"].includes(key)) {
      setError(key as keyof AuthFormValues, { type: "server", message });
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
  const schema = registering ? registerFormSchema : loginFormSchema;
  const form = useForm<AuthFormValues>({
    resolver: zodResolver(schema) as unknown as Resolver<AuthFormValues>,
    defaultValues: defaults,
    mode: "onSubmit",
  });
  const password = useWatch({ control: form.control, name: "password" }) ?? "";
  const longEnough = password.length >= 8;
  const hasRequirement = /[0-9!@#$%^&*(),.?":{}|<>_\-+=]/.test(password);
  const busy = loginMutation.isPending || registerMutation.isPending;

  async function submit(values: AuthFormValues) {
    try {
      if (registering) {
        const input: RegisterInput = {
          name: values.name,
          email: values.email,
          password: values.password,
          termsAccepted: true,
        };
        await registerMutation.mutateAsync(input);
        toast.success(content.alerts.created);
        router.replace("/login");
        return;
      }

      const input: LoginInput = {
        identifier: values.identifier,
        password: values.password,
        remember: values.remember,
      };
      const user = await loginMutation.mutateAsync(input);
      router.replace(rolePagesPath(user.role));
    } catch (error) {
      const apiError = error instanceof AuthApiError ? error : undefined;
      if (apiError?.code === "EMAIL_EXISTS" && registering) {
        const message = content.errors.duplicateEmail(values.email);
        form.setError("email", { type: "server", message });
        toast.error(message);
      } else if (apiError?.status === 401 && !registering) {
        form.setError("identifier", { type: "server", message: content.alerts.invalidCredentials });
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

  function onInvalid(errors: FieldErrors<AuthFormValues>) {
    const count = Object.keys(errors).length;
    if (registering && count > 0) toast.error(content.errors.validationSummary(count));
  }

  const inputClass = (name: keyof AuthFormValues) => `auth-input${form.formState.errors[name] ? " has-error" : ""}`;
  const errorText = (name: keyof AuthFormValues) => form.formState.errors[name]?.message;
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
              <label htmlFor={registering ? "email" : "identifier"}>{registering ? content.fields.email : content.fields.identifier}</label>
              <input
                id={registering ? "email" : "identifier"}
                className={inputClass(registering ? "email" : "identifier")}
                type={registering ? "email" : "text"}
                autoComplete={registering ? "email" : "username"}
                required
                aria-invalid={Boolean(form.formState.errors[registering ? "email" : "identifier"])}
                aria-describedby={errorText(registering ? "email" : "identifier") ? `${registering ? "email" : "identifier"}-error` : undefined}
                {...form.register(registering ? "email" : "identifier")}
              />
              {errorText(registering ? "email" : "identifier") && <p className="field-error" id={`${registering ? "email" : "identifier"}-error`}>{errorText(registering ? "email" : "identifier")}</p>}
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
