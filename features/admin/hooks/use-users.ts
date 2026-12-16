"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreateManagedUserInput } from "../../auth/schemas";
import type { UpdateManagedUserInput } from "../../auth/schemas";
import type { UserDirectoryFilters } from "../types";
import { userManagementApi } from "../services/users-api";

export const adminUsersQueryKey = ["admin", "users"] as const;

export function useAdminUsers(filters: Omit<UserDirectoryFilters, "offset">) {
  return useInfiniteQuery({
    queryKey: [...adminUsersQueryKey, filters],
    queryFn: ({ pageParam }) => userManagementApi.list({ ...filters, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => lastPage.nextOffset ?? undefined,
    retry: false,
  });
}

export function useCreateWorkspaceUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["admin", "users", "create"],
    mutationFn: (input: CreateManagedUserInput) => userManagementApi.create(input),
    gcTime: 0,
    retry: false,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: adminUsersQueryKey });
    },
  });
}

export function useUpdateWorkspaceUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["admin", "users", "update"],
    mutationFn: ({ id, input }: { id: string; input: UpdateManagedUserInput }) => userManagementApi.update(id, input),
    retry: false,
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: adminUsersQueryKey }),
  });
}

export function useDeleteWorkspaceUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["admin", "users", "delete"],
    mutationFn: (id: string) => userManagementApi.delete(id),
    retry: false,
    onSuccess: async () => queryClient.invalidateQueries({ queryKey: adminUsersQueryKey }),
  });
}
