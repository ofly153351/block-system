"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi } from "../services/auth-api";
import type { LoginInput, RegisterInput } from "../schemas";
import type { AuthUser } from "../types";

export const currentUserQueryKey = ["auth", "current-user"] as const;

export function useCurrentUser(initialUser?: AuthUser, enabled = true) {
  return useQuery<AuthUser | null>({
    queryKey: currentUserQueryKey,
    queryFn: authApi.currentUser,
    initialData: initialUser,
    initialDataUpdatedAt: initialUser ? 0 : undefined,
    staleTime: 0,
    retry: false,
    enabled,
  });
}

export function useLoginMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["auth", "login"],
    mutationFn: (input: LoginInput) => authApi.login(input),
    gcTime: 0,
    retry: false,
    onSuccess: (user) => queryClient.setQueryData(currentUserQueryKey, user),
  });
}

export function useRegisterMutation() {
  return useMutation({
    mutationKey: ["auth", "register"],
    mutationFn: (input: RegisterInput) => authApi.register(input),
    gcTime: 0,
    retry: false,
  });
}

export function useLogoutMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationKey: ["auth", "logout"],
    mutationFn: authApi.logout,
    gcTime: 0,
    retry: false,
    onSuccess: async () => {
      await queryClient.cancelQueries({ queryKey: currentUserQueryKey });
      queryClient.setQueryData<AuthUser | null>(currentUserQueryKey, null);
    },
  });
}
