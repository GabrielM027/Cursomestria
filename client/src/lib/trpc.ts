import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createAdminAccount,
  createCopaTournament,
  correctCopaMatch,
  getCopaMatchState,
  deleteSponsor,
  deleteHighlight,
  deleteGalleryItem,
  createSeason,
  getAdminClubData,
  getPublicClubData,
  listAdminAccounts,
  loginAdmin,
  logoutAdmin,
  requireAdmin,
  resetSelectionOverrides,
  saveFootballEntity,
  saveGalleryItem,
  saveHighlight,
  saveMatch,
  savePlayer,
  saveSelectionFormation,
  saveSelectionOverride,
  saveSelectionOverrides,
  saveSponsor,
  postponeCopaTournament,
  resolveCopaFixture,
  setCopaTournamentStatus,
  setCopaFinalFormat,
  updateCopaFixture,
  searchFootballBadge,
  setAdminAccountActive,
  uploadMedia,
} from "./amigosData";

const queryHook = (key: (input: any) => unknown[], fn: (input: any) => Promise<any>, defaults: any = {}) => ({
  useQuery(input?: any, options?: any): any {
    return useQuery<any>({ queryKey: key(input), queryFn: () => fn(input), ...defaults, ...(options ?? {}) });
  },
});

const mutationHook = (fn: (input?: any) => Promise<any>) => ({
  useMutation(): any {
    return useMutation<any, Error, any>({ mutationFn: fn });
  },
});

export const trpc = {
  useUtils() {
    const client = useQueryClient();
    return {
      club: { publicData: { invalidate: () => client.invalidateQueries({ queryKey: ["club", "publicData"] }) } },
      admin: {
        data: { invalidate: () => client.invalidateQueries({ queryKey: ["admin", "data"] }) },
        access: { list: { invalidate: () => client.invalidateQueries({ queryKey: ["admin", "access", "list"] }) } },
      },
      adminAuth: {
        me: {
          invalidate: () => client.invalidateQueries({ queryKey: ["adminAuth", "me"] }),
          setData: (_input: unknown, data: unknown) => client.setQueryData(["adminAuth", "me"], data),
        },
      },
    };
  },
  club: { publicData: queryHook(() => ["club", "publicData"], () => getPublicClubData(), {
    refetchInterval: (query: any) => ["active", "paused"].includes(query.state.data?.copa?.status) ? 30_000 : false,
  }) },
  adminAuth: {
    me: queryHook(() => ["adminAuth", "me"], () => requireAdmin()),
    login: mutationHook(loginAdmin),
    logout: mutationHook(() => logoutAdmin()),
  },
  admin: {
    data: queryHook(() => ["admin", "data"], () => getAdminClubData()),
    searchBadge: queryHook(input => ["admin", "searchBadge", input?.term], searchFootballBadge),
    saveEntity: mutationHook(saveFootballEntity),
    savePlayer: mutationHook(savePlayer),
    saveMatch: mutationHook(saveMatch),
    saveHighlight: mutationHook(saveHighlight),
    deleteHighlight: mutationHook(deleteHighlight),
    saveSponsor: mutationHook(saveSponsor),
    deleteSponsor: mutationHook(deleteSponsor),
    saveGalleryItem: mutationHook(saveGalleryItem),
    deleteGalleryItem: mutationHook(deleteGalleryItem),
    createSeason: mutationHook(createSeason),
    copa: {
      create: mutationHook(createCopaTournament),
      setStatus: mutationHook(setCopaTournamentStatus),
      setFinalFormat: mutationHook(setCopaFinalFormat),
      updateFixture: mutationHook(updateCopaFixture),
      postpone: mutationHook(postponeCopaTournament),
      resolveFixture: mutationHook(resolveCopaFixture),
      matchState: queryHook(input => ["admin", "copa", "matchState", input?.fixtureId, input?.matchId], getCopaMatchState),
      correctMatch: mutationHook(correctCopaMatch),
    },
    selection: {
      saveOverride: mutationHook(saveSelectionOverride),
      saveOverrides: mutationHook(saveSelectionOverrides),
      saveFormation: mutationHook(saveSelectionFormation),
      resetOverrides: mutationHook(resetSelectionOverrides),
    },
    uploadMedia: mutationHook(uploadMedia),
    access: {
      list: queryHook(() => ["admin", "access", "list"], () => listAdminAccounts()),
      create: mutationHook(createAdminAccount),
      setActive: mutationHook(setAdminAccountActive),
    },
  },
};
