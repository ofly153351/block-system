"use client";

import { useEffect, useState, type FormEvent } from "react";
import { CheckCircleIcon, NoSymbolIcon, PencilSquareIcon, TrashIcon, XCircleIcon } from "@heroicons/react/24/outline";
import { toast } from "sonner";
import { PageHeader } from "../../../components/layout/page-header";
import { createManagedUserSchema, updateManagedUserSchema } from "../../auth/schemas";
import { authContent, workspaceContent } from "../../auth/content";
import type { AuthRole, AuthUser } from "../../auth/types";
import { AdminSidebar } from "./admin-sidebar";
import { useAdminUsers, useCreateWorkspaceUser, useDeleteWorkspaceUser, useUpdateWorkspaceUser } from "../hooks/use-users";
import { UserManagementApiError } from "../services/users-api";
import type { ManagedUserEditValues, UserDirectoryRoleFilter, UserDirectoryStatusFilter, UserManagementFormValues } from "../types";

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
  role: "GENERAL_USER",
  status: "Active",
};

const accountRoles: AuthRole[] = ["GENERAL_USER", "SUPER_ADMIN"];
const PAGE_SIZE = 25;

export function UserManagementPanel({ user, isLoggingOut, onLogout }: UserManagementPanelProps) {
  const content = workspaceContent.userManagement;
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<UserDirectoryRoleFilter>("all");
  const [statusFilter, setStatusFilter] = useState<UserDirectoryStatusFilter>("all");
  const [values, setValues] = useState<UserManagementFormValues>(initialForm);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof UserManagementFormValues, string>>>({});
  const [formError, setFormError] = useState("");
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState<ManagedUserEditValues | null>(null);
  const [editErrors, setEditErrors] = useState<Partial<Record<keyof ManagedUserEditValues, string>>>({});
  const [editError, setEditError] = useState("");
  const users = useAdminUsers({ search, role: roleFilter, status: statusFilter, limit: PAGE_SIZE });
  const createUser = useCreateWorkspaceUser();
  const updateUser = useUpdateWorkspaceUser();
  const deleteUser = useDeleteWorkspaceUser();
  const listedUsers = users.data?.pages.flatMap((page) => page.users) ?? [];
  const passwordLongEnough = values.password.length >= 8;
  const passwordHasSymbol = /[!@#$%^&*(),.?":{}|<>_\-+=]/.test(values.password);

  useEffect(() => {
    const timeout = window.setTimeout(() => setSearch(searchInput.trim()), 250);
    return () => window.clearTimeout(timeout);
  }, [searchInput]);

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
      toast.error(content.validationSummary(Object.keys(errors).length));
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
          toast.error(content.validationSummary(Object.keys(error.fields).length));
        } else if (error.code === "EMAIL_EXISTS") {
          setFieldErrors({ email: error.message });
          toast.error(error.message);
        } else if (error.code === "USERNAME_EXISTS") {
          setFieldErrors({ username: error.message });
          toast.error(error.message);
        } else setFormError(error.message);
      } else setFormError(content.userCreateFailed);
    }
  }

  function roleLabel(role: AuthRole) {
    return role === "SUPER_ADMIN" ? content.superadminRole : content.generalUser;
  }

  function beginEdit(workspaceUser: AuthUser) {
    setEditingUserId(workspaceUser.id);
    setEditValues({ name: workspaceUser.name, username: workspaceUser.username, email: workspaceUser.email, role: workspaceUser.role });
    setEditErrors({});
    setEditError("");
  }

  function cancelEdit() {
    setEditingUserId(null);
    setEditValues(null);
    setEditErrors({});
    setEditError("");
  }

  async function handleEdit(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    if (!editValues) return;
    setEditErrors({});
    setEditError("");
    const parsed = updateManagedUserSchema.safeParse(editValues);
    if (!parsed.success) {
      const errors: Partial<Record<keyof ManagedUserEditValues, string>> = {};
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof ManagedUserEditValues | undefined;
        if (field && !errors[field]) errors[field] = issue.message;
      }
      setEditErrors(errors);
      toast.error(content.validationSummaryEdit(Object.keys(errors).length));
      return;
    }
    try {
      await updateUser.mutateAsync({ id, input: parsed.data });
      cancelEdit();
      toast.success(content.userUpdated);
    } catch (error) {
      if (error instanceof UserManagementApiError) {
        if (error.fields) setEditErrors(error.fields as Partial<Record<keyof ManagedUserEditValues, string>>);
        setEditError(error.message);
      } else setEditError(content.userUpdateFailed);
    }
  }

  async function toggleStatus(workspaceUser: AuthUser) {
    if (workspaceUser.status === "Deleted") return;
    const status = workspaceUser.status === "Active" ? "Inactive" : "Active";
    try {
      await updateUser.mutateAsync({ id: workspaceUser.id, input: { status } });
      toast.success(status === "Active" ? content.userActivated : content.userDeactivated);
    } catch (error) {
      toast.error(error instanceof UserManagementApiError ? error.message : content.userUpdateFailed);
    }
  }

  async function removeUser(workspaceUser: AuthUser) {
    if (workspaceUser.status === "Deleted" || !window.confirm(content.deleteConfirmation(workspaceUser.name))) return;
    try {
      await deleteUser.mutateAsync(workspaceUser.id);
      toast.success(content.userDeleted);
    } catch (error) {
      toast.error(error instanceof UserManagementApiError ? error.message : content.userDeleteFailed);
    }
  }

  const renderFieldError = (field: keyof UserManagementFormValues) => fieldErrors[field]
    ? <span className="field-error">{fieldErrors[field]}</span>
    : null;

  return (
    <main className="admin-shell">
      <AdminSidebar activeItem="users" user={user} isLoggingOut={isLoggingOut} onLogout={onLogout} />
      <section className="admin-main">
        <PageHeader role={user.role} variant="admin" title={content.title} description={content.adminDescription} />
        <div className="admin-content">
          <section className="admin-directory" aria-labelledby="admin-directory-title">
            <div className="admin-user-filters">
              <label>{content.searchUsers}<input type="search" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} /></label>
              <label>{content.filterRole}<select value={roleFilter} onChange={(event) => setRoleFilter(event.target.value as UserDirectoryRoleFilter)}>
                <option value="all">{content.allRoles}</option>
                {accountRoles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
              </select></label>
              <label>{content.filterStatus}<select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as UserDirectoryStatusFilter)}>
                <option value="all">{content.allStatuses}</option>
                <option value="Active">{content.activeStatus}</option>
                <option value="Inactive">{content.inactiveStatus}</option>
                <option value="Deleted">{content.deletedStatus}</option>
              </select></label>
            </div>
            <div className="admin-table-wrap">
              <table>
                <thead><tr>
                  <th>{content.fullName}</th><th>{content.username}</th><th>{content.workEmail}</th>
                  <th>{content.role}</th><th>{content.status}</th><th>{content.createdDate}</th><th>{content.actions}</th>
                </tr></thead>
                <tbody>
                  {users.isPending && Array.from({ length: 3 }, (_, index) => (
                    <tr key={index} aria-hidden="true" className="admin-user-skeleton-row"><td colSpan={7}><span className="admin-user-skeleton" /></td></tr>
                  ))}
                  {users.isError && <tr><td colSpan={7} className="admin-empty admin-users-error" role="alert">
                    <strong id="admin-directory-title">{content.usersLoadFailed}</strong>
                    <button type="button" onClick={() => void users.refetch()}>{content.retry}</button>
                  </td></tr>}
                  {users.isSuccess && listedUsers.length === 0 && <tr><td colSpan={7} className="admin-empty">
                    <strong id="admin-directory-title">{search || roleFilter !== "all" || statusFilter !== "all" ? content.noMatchingUsers : content.noUsers}</strong>
                    <span>{content.noUsersDescription}</span>
                  </td></tr>}
                  {listedUsers.map((workspaceUser) => (
                    <tr key={workspaceUser.id}>
                      <td className="admin-user-name-cell" title={workspaceUser.name}>{workspaceUser.name}</td>
                      <td className="admin-user-username-cell" title={workspaceUser.username}>{workspaceUser.username}</td>
                      <td className="admin-user-email-cell" title={workspaceUser.email}>{workspaceUser.email}</td>
                      <td><span className={`admin-role-badge ${workspaceUser.role === "SUPER_ADMIN" ? "admin-role-super-admin" : "admin-role-general-user"}`}>{roleLabel(workspaceUser.role)}</span></td>
                      <td>
                        <span className={`admin-status-badge ${workspaceUser.status === "Active" ? "admin-status-active" : workspaceUser.status === "Deleted" ? "admin-status-deleted" : "admin-status-inactive"}`}>
                          {workspaceUser.status === "Active" ? <CheckCircleIcon aria-hidden="true" className="admin-table-icon" /> : <XCircleIcon aria-hidden="true" className="admin-table-icon" />}
                          <span>{workspaceUser.status}</span>
                        </span>
                      </td>
                      <td>{new Intl.DateTimeFormat(undefined, { dateStyle: "medium" }).format(new Date(workspaceUser.createdAt))}</td>
                      <td className="admin-user-actions">
                        <button className="admin-user-action admin-user-action-edit" type="button" onClick={() => beginEdit(workspaceUser)} disabled={workspaceUser.status === "Deleted"} title={content.edit}>
                          <PencilSquareIcon aria-hidden="true" className="admin-table-icon" /><span>{content.edit}</span>
                        </button>
                        <button className={`admin-user-action ${workspaceUser.status === "Active" ? "admin-user-action-deactivate" : "admin-user-action-activate"}`} type="button" onClick={() => void toggleStatus(workspaceUser)} disabled={workspaceUser.status === "Deleted" || updateUser.isPending} title={workspaceUser.status === "Active" ? content.deactivate : content.activate}>
                          {workspaceUser.status === "Active" ? <NoSymbolIcon aria-hidden="true" className="admin-table-icon" /> : <CheckCircleIcon aria-hidden="true" className="admin-table-icon" />}
                          <span>{workspaceUser.status === "Active" ? content.deactivate : content.activate}</span>
                        </button>
                        <button className="admin-user-action admin-user-action-delete" type="button" onClick={() => void removeUser(workspaceUser)} disabled={workspaceUser.status === "Deleted" || deleteUser.isPending} title={content.delete}>
                          <TrashIcon aria-hidden="true" className="admin-table-icon" /><span>{content.delete}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {users.hasNextPage && <button className="admin-load-more" type="button" onClick={() => void users.fetchNextPage()} disabled={users.isFetchingNextPage}>
              {users.isFetchingNextPage ? content.loadingMore : content.loadMore}
            </button>}
            {editingUserId && editValues && <form className="admin-user-edit-form" onSubmit={(event) => void handleEdit(event, editingUserId)}>
              <h2>{content.editUser}</h2>
              <label>{content.fullName}<input value={editValues.name} onChange={(event) => setEditValues({ ...editValues, name: event.target.value })} aria-invalid={Boolean(editErrors.name)} />{editErrors.name && <span className="field-error">{editErrors.name}</span>}</label>
              <label>{content.username}<input value={editValues.username} onChange={(event) => setEditValues({ ...editValues, username: event.target.value })} aria-invalid={Boolean(editErrors.username)} />{editErrors.username && <span className="field-error">{editErrors.username}</span>}</label>
              <label>{content.workEmail}<input type="email" value={editValues.email} onChange={(event) => setEditValues({ ...editValues, email: event.target.value })} aria-invalid={Boolean(editErrors.email)} />{editErrors.email && <span className="field-error">{editErrors.email}</span>}</label>
              <label>{content.role}<select value={editValues.role} onChange={(event) => setEditValues({ ...editValues, role: event.target.value as AuthRole })}>
                {accountRoles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
              </select></label>
              {editError && <p className="admin-user-form-error" role="alert">{editError}</p>}
              <div><button type="submit" disabled={updateUser.isPending}>{content.saveChanges}</button><button type="button" onClick={cancelEdit}>{content.cancelEdit}</button></div>
            </form>}
          </section>
          <section className="admin-add-card" aria-labelledby="admin-add-title">
            <div className="admin-add-heading"><h2 id="admin-add-title">{content.addUser}</h2><p>{content.addUserDescription}</p></div>
            <form className="admin-user-form" onSubmit={handleCreate} noValidate>
              <label htmlFor="admin-user-name">{content.fullName}
                <input id="admin-user-name" name="name" type="text" autoComplete="name" value={values.name} onChange={(event) => updateField("name", event.target.value)} aria-invalid={Boolean(fieldErrors.name)} />{renderFieldError("name")}
              </label>
              <label htmlFor="admin-user-username">{content.username}
                <input id="admin-user-username" name="username" type="text" autoComplete="username" autoCapitalize="none" placeholder={content.usernamePlaceholder} value={values.username} onChange={(event) => updateField("username", event.target.value)} aria-invalid={Boolean(fieldErrors.username)} />{renderFieldError("username")}
              </label>
              <label htmlFor="admin-user-email">{content.workEmail}
                <input id="admin-user-email" name="email" type="email" autoComplete="email" placeholder={content.workEmailPlaceholder} value={values.email} onChange={(event) => updateField("email", event.target.value)} aria-invalid={Boolean(fieldErrors.email)} />{renderFieldError("email")}
              </label>
              <label htmlFor="admin-user-password">{content.initialPassword}
                <input id="admin-user-password" name="password" type="password" autoComplete="new-password" value={values.password} onChange={(event) => updateField("password", event.target.value)} aria-invalid={Boolean(fieldErrors.password)} />
                {fieldErrors.password ? <span className="field-error">{fieldErrors.password}</span> : <span className="admin-user-hint">{content.initialPasswordHint}</span>}
              </label>
              <div className="requirements" aria-live="polite">
                <p className={passwordLongEnough ? "met" : ""}><span aria-hidden="true" data-met={passwordLongEnough} />{authContent.requirementLength}</p>
                <p className={passwordHasSymbol ? "met" : ""}><span aria-hidden="true" data-met={passwordHasSymbol} />{authContent.requirementSymbol}</p>
              </div>
              <label htmlFor="admin-user-role">{content.role}<select id="admin-user-role" name="role" value={values.role} onChange={(event) => updateField("role", event.target.value as AuthRole)}>
                {accountRoles.map((role) => <option key={role} value={role}>{roleLabel(role)}</option>)}
              </select></label>
              <label htmlFor="admin-user-status">{content.status}<select id="admin-user-status" name="status" value={values.status} onChange={(event) => updateField("status", event.target.value as "Active" | "Inactive")}>
                <option value="Active">{content.activeStatus}</option><option value="Inactive">{content.inactiveStatus}</option>
              </select></label>
              {formError && <p className="admin-user-form-error" role="alert">{formError}</p>}
              <button className="admin-create-button" type="submit" disabled={createUser.isPending}>{createUser.isPending ? content.creatingUser : content.createUser}</button>
            </form>
          </section>
        </div>
      </section>
    </main>
  );
}