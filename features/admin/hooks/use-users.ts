"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateManagedUserInput } from "../../auth/schemas";
import { userManagementApi } from "../services/users-api";

export const adminUsersQueryKey = ["admin", "users"] as const;

export function useAdminUsers() {
  return useQuery({
    queryKey: adminUsersQueryKey,
    queryFn: userManagementApi.list,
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
