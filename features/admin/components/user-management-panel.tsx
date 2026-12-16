"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { PageHeader } from "../../../components/layout/page-header";
import { createManagedUserSchema } from "../../auth/schemas";
import { workspaceContent } from "../../auth/content";
import type { AuthRole, AuthUser } from "../../auth/types";
import { AdminSidebar } from "./admin-sidebar";
import { useAdminUsers, useCreateWorkspaceUser } from "../hooks/use-users";
import { UserManagementApiError } from "../services/users-api";
import type { UserManagementFormValues } from "../types";

interface UserManagementPanelProps {
  user: AuthUser;
  isLoggingOut: boolean;
  onLogout: () => void;
}

const initialForm: UserManagementFormValues = {
  name: "",
  username: "",
  email: "",
  password: "",
  role: "user",
};

const roles: AuthRole[] = ["user", "editor", "viewer", "superadmin"];

export function UserManagementPanel({ user, isLoggingOut, onLogout }: UserManagementPanelProps) {
  const content = workspaceContent.userManagement;
  const users = useAdminUsers();
  const createUser = useCreateWorkspaceUser();
  const [values, setValues] = useState<UserManagementFormValues>(initialForm);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof UserManagementFormValues, string>>>({});
  const [formError, setFormError] = useState("");

  function updateField<K extends keyof UserManagementFormValues>(field: K, value: UserManagementFormValues[K]) {
    setValues((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => ({ ...current, [field]: undefined }));
    setFormError("");
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError("");
    const parsed = createManagedUserSchema.safeParse(values);
    if (!parsed.success) {
      const errors: Partial<Record<keyof UserManagementFormValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof UserManagementFormValues | undefined;
        if (field && !errors[field]) errors[field] = issue.message;
      }
      setFieldErrors(errors);
      return;
    }

    try {
      await createUser.mutateAsync(parsed.data);
      setValues(initialForm);
      toast.success(content.userCreated);
    } catch (error) {
      if (error instanceof UserManagementApiError) {
        if (error.fields) {
          setFieldErrors(error.fields as Partial<Record<keyof UserManagementFormValues, string>>);
          setFormError("");
        } else if (error.code === "EMAIL_EXISTS") {
          setFieldErrors({ email: error.message });
          setFormError("");
        } else if (error.code === "USERNAME_EXISTS") {
          setFieldErrors({ username: error.message });
          setFormError("");
        } else {
          setFormError(error.message);
        }
      } else {
        setFormError(content.userCreateFailed);
      }
    }
  }

  function roleLabel(role: AuthRole) {
    if (role === "superadmin") return content.superadminRole;
    if (role === "editor") return content.editorRole;
    if (role === "viewer") return content.viewerRole;
    return content.generalUser;
  }

  return (
    <main className="admin-shell">
      <AdminSidebar activeItem="users" user={user} isLoggingOut={isLoggingOut} onLogout={onLogout} />
      <section className="admin-main">
        <PageHeader role={user.role} variant="admin" title={content.title} description={content.adminDescription} />
        <div className="admin-content">
          <section className="admin-directory" aria-labelledby="admin-directory-title">
            <div className="admin-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>{content.fullName}</th>
                    <th>{content.username}</th>
                    <th>{content.workEmail}</th>
                    <th>{content.role}</th>
                    <th>{content.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {users.isPending && Array.from({ length: 3 }, (_, index) => (
                    <tr key={index} aria-hidden="true" className="admin-user-skeleton-row">
                      <td colSpan={5}><span className="admin-user-skeleton" /></td>
                    </tr>
                  ))}
                  {users.isError && (
                    <tr><td colSpan={5} className="admin-empty admin-users-error" role="alert">
                      <strong id="admin-directory-title">{content.usersLoadFailed}</strong>
                      <button type="button" onClick={() => void users.refetch()}>{content.retry}</button>
                    </td></tr>
                  )}
                  {users.isSuccess && users.data.length === 0 && (
                    <tr><td colSpan={5} className="admin-empty">
                      <strong id="admin-directory-title">{content.noUsers}</strong>
                      <span>{content.noUsersDescription}</span>
                    </td></tr>
                  )}
                  {users.data?.map((workspaceUser) => (
                    <tr key={workspaceUser.id}>
                      <td>{workspaceUser.name}</td>
                      <td>{workspaceUser.username}</td>
                      <td>{workspaceUser.email}</td>
                      <td>{roleLabel(workspaceUser.role)}</td>
                      <td>{workspaceUser.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section className="admin-add-card" aria-labelledby="admin-add-title">
            <div className="admin-add-heading">
              <h2 id="admin-add-title">{content.addUser}</h2>
              <p>{content.addUserDescription}</p>
            </div>
            <form className="admin-user-form" onSubmit={handleCreate} noValidate>
              <label htmlFor="admin-user-name">{content.fullName}
                <input id="admin-user-name" name="name" type="text" autoComplete="name" placeholder={content.fullNamePlaceholder} value={values.name} onChange={(event) => updateField("name", event.target.value)} aria-invalid={Boolean(fieldErrors.name)} aria-describedby={fieldErrors.name ? "admin-user-name-error" : undefined} />
                {fieldErrors.name && <span className="field-error" id="admin-user-name-error">{fieldErrors.name}</span>}
              </label>
              <label htmlFor="admin-user-username">{content.username}
                <input id="admin-user-username" name="username" type="text" autoComplete="username" autoCapitalize="none" placeholder={content.usernamePlaceholder} value={values.username} onChange={(event) => updateField("username", event.target.value)} aria-invalid={Boolean(fieldErrors.username)} aria-describedby={fieldErrors.username ? "admin-user-username-error" : undefined} />
                {fieldErrors.username && <span className="field-error" id="admin-user-username-error">{fieldErrors.username}</span>}
              </label>
              <label htmlFor="admin-user-email">{content.workEmail}
                <input id="admin-user-email" name="email" type="email" autoComplete="email" placeholder={content.workEmailPlaceholder} value={values.email} onChange={(event) => updateField("email", event.target.value)} aria-invalid={Boolean(fieldErrors.email)} aria-describedby={fieldErrors.email ? "admin-user-email-error" : undefined} />
                {fieldErrors.email && <span className="field-error" id="admin-user-email-error">{fieldErrors.email}</span>}
              </label>
              <label htmlFor="admin-user-password">{content.initialPassword}
                <input id="admin-user-password" name="password" type="password" autoComplete="new-password" value={values.password} onChange={(event) => updateField("password", event.target.value)} aria-invalid={Boolean(fieldErrors.password)} aria-describedby={fieldErrors.password ? "admin-user-password-error" : "admin-user-password-hint"} />
                {fieldErrors.password ? <span className="field-error" id="admin-user-password-error">{fieldErrors.password}</span> : <span className="admin-user-hint" id="admin-user-password-hint">{content.initialPasswordHint}</span>}
              </label>
              <label htmlFor="admin-user-role">{content.role}
                <select id="admin-user-role" name="role" value={values.role} onChange={(event) => updateField("role", event.target.value as AuthRole)}>
                  {roles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
                </select>
              </label>
              {formError && <p className="admin-user-form-error" role="alert">{formError}</p>}
              <button className="admin-create-button" type="submit" disabled={createUser.isPending}>
                {createUser.isPending ? content.creatingUser : content.createUser}
              </button>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}
