"use client";

import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  PageCreateValues,
  PageListFilters,
  PagePublicationValues,
  PageShareUpdateValues,
  PageShareValues,
  PageUpdateValues,
} from "../types";
import { pageManagementApi } from "../services/pages-api";

export const pagesQueryKey = ["pages"] as const;

export function usePages(filters: Omit<PageListFilters, "offset">, enabled = true) {
  return useInfiniteQuery({
    queryKey: [...pagesQueryKey, filters],
    queryFn: ({ pageParam }) => pageManagementApi.list({ ...filters, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (page) => page.nextOffset ?? undefined,
    enabled,
    retry: false,
  });
}

export function usePageShares(pageId: string | null) {
  return useQuery({
    queryKey: [...pagesQueryKey, pageId, "shares"],
    queryFn: () => pageManagementApi.shares(pageId!),
    enabled: Boolean(pageId),
    retry: false,
  });
}

export function usePageShareCandidates(pageId: string | null, search: string) {
  return useQuery({
    queryKey: [...pagesQueryKey, pageId, "candidates", search.trim()],
    queryFn: () => pageManagementApi.shareCandidates(pageId!, search),
    enabled: Boolean(pageId),
    retry: false,
  });
}

function useRefreshPageData() {
  const queryClient = useQueryClient();
  return async (pageId?: string) => {
    await queryClient.invalidateQueries({ queryKey: pagesQueryKey });
    if (pageId) await queryClient.invalidateQueries({ queryKey: [...pagesQueryKey, pageId] });
  };
}

export function useCreatePage() {
  const refresh = useRefreshPageData();
  return useMutation({
    mutationKey: [...pagesQueryKey, "create"],
    mutationFn: (input: PageCreateValues) => pageManagementApi.create(input),
    retry: false,
    onSuccess: () => refresh(),
  });
}

export function useUpdatePage() {
  const refresh = useRefreshPageData();
  return useMutation({
    mutationKey: [...pagesQueryKey, "update"],
    mutationFn: ({ id, input }: { id: string; input: PageUpdateValues }) => pageManagementApi.update(id, input),
    retry: false,
    onSuccess: (_page, variables) => refresh(variables.id),
  });
}

export function useDeletePage() {
  const refresh = useRefreshPageData();
  return useMutation({
    mutationKey: [...pagesQueryKey, "delete"],
    mutationFn: (id: string) => pageManagementApi.delete(id),
    retry: false,
    onSuccess: () => refresh(),
  });
}

export function useSharePage() {
  const refresh = useRefreshPageData();
  return useMutation({
    mutationKey: [...pagesQueryKey, "share"],
    mutationFn: ({ id, input }: { id: string; input: PageShareValues }) => pageManagementApi.share(id, input),
    retry: false,
    onSuccess: (_shares, variables) => refresh(variables.id),
  });
}

export function useUpdatePageShare() {
  const refresh = useRefreshPageData();
  return useMutation({
    mutationKey: [...pagesQueryKey, "share-update"],
    mutationFn: ({ id, userId, input }: { id: string; userId: string; input: PageShareUpdateValues }) => pageManagementApi.updateShare(id, userId, input),
    retry: false,
    onSuccess: (_shares, variables) => refresh(variables.id),
  });
}

export function useRevokePageShare() {
  const refresh = useRefreshPageData();
  return useMutation({
    mutationKey: [...pagesQueryKey, "share-revoke"],
    mutationFn: ({ id, userId }: { id: string; userId: string }) => pageManagementApi.revokeShare(id, userId),
    retry: false,
    onSuccess: (_shares, variables) => refresh(variables.id),
  });
}

export function useSetPagePublication() {
  const refresh = useRefreshPageData();
  return useMutation({
    mutationKey: [...pagesQueryKey, "publication"],
    mutationFn: ({ id, input }: { id: string; input: PagePublicationValues }) => pageManagementApi.setPublication(id, input),
    retry: false,
    onSuccess: (_page, variables) => refresh(variables.id),
  });
}
