// src/store/api/teamsApi.ts
import { baseApi } from "./baseApi";

export interface Team {
  id: string;
  name: string;
  ageGroup: string;
  teamFormat?: string;
  coach?: { _id: string; firstName: string; lastName: string };
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  studentCount: number;
  academyId?: string;
  franchiseId?: string;
  franchise?: { id: string; name: string };
}

export interface TacticalGroupDto {
  id: string;
  name: string;
  teamFormat: string;
  formationType: string;
  squad: Record<string, string>;
  subs: string[];
  x: number;
  y: number;
}

export interface FormationPreset {
  id: string;
  label: string;
  formationType: string;
  teamFormat?: string;
  squad: Record<string, string>;
  groups?: TacticalGroupDto[];
}

export interface TeamDetail extends Omit<Team, "coach"> {
  coachId?: { firstName: string; lastName: string };
  students: {
    _id: string;
    firstName: string;
    lastName: string;
    photo?: string;
    jerseyNumber?: number;
    position?: string;
    attendancePercentage: number;
    overallRating: number;
    teamId?: string;
    teamIds?: string[];
    franchiseId?: string;
    franchise?: { id: string; name: string };
    branchName?: string;
  }[];
  formationPresets?: FormationPreset[];
  tacticalGroups?: TacticalGroupDto[];
}

export interface CreateTeamBody {
  name: string;
  ageGroup: string;
  teamFormat?: string;
  franchiseId?: string;
  academyId?: string;
  coachId?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

export const teamsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    listTeams: builder.query<Team[], { franchiseId?: string; academyId?: string }>({
      query: (params) => ({ url: "/teams", params }),
      transformResponse: (res: { data: Team[] }) => res.data,
      providesTags: ["Team"],
    }),
    getTeamById: builder.query<TeamDetail, string>({
      query: (id) => `/teams/${id}`,
      transformResponse: (res: { data: TeamDetail }) => res.data,
      providesTags: (_r, _e, id) => [{ type: "Team", id }],
    }),
    createTeam: builder.mutation<Team, CreateTeamBody>({
      query: (body) => ({ url: "/teams", method: "POST", body }),
      transformResponse: (res: { data: Team }) => res.data,
      invalidatesTags: ["Team", "Dashboard", "Franchise"],
    }),
    updateTeam: builder.mutation<Team, { id: string; body: Partial<CreateTeamBody> }>({
      query: ({ id, body }) => ({ url: `/teams/${id}`, method: "PUT", body }),
      transformResponse: (res: { data: Team }) => res.data,
      invalidatesTags: ["Team", "Dashboard", "Franchise"],
    }),
    deleteTeam: builder.mutation<void, string>({
      query: (id) => ({ url: `/teams/${id}`, method: "DELETE" }),
      invalidatesTags: ["Team", "Dashboard", "Franchise", { type: "Student", id: "LIST" }],
    }),
    saveFormationPreset: builder.mutation<FormationPreset, { teamId: string; preset: FormationPreset }>({
      query: ({ teamId, preset }) => ({
        url: `/teams/${teamId}/formation-presets`,
        method: "POST",
        body: preset,
      }),
      transformResponse: (res: { data: FormationPreset }) => res.data,
      invalidatesTags: (_r, _e, { teamId }) => [{ type: "Team", id: teamId }],
    }),
    deleteFormationPreset: builder.mutation<void, { teamId: string; presetId: string }>({
      query: ({ teamId, presetId }) => ({
        url: `/teams/${teamId}/formation-presets/${presetId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, { teamId }) => [{ type: "Team", id: teamId }],
    }),
    saveTacticalGroups: builder.mutation<TacticalGroupDto[], { teamId: string; groups: TacticalGroupDto[] }>({
      query: ({ teamId, groups }) => ({
        url: `/teams/${teamId}/tactical-groups`,
        method: "PUT",
        body: { groups },
      }),
      transformResponse: (res: { data: TacticalGroupDto[] }) => res.data,
      invalidatesTags: (_r, _e, { teamId }) => [{ type: "Team", id: teamId }],
    }),
    addStudentToTeam: builder.mutation<void, { teamId: string; studentId: string }>({
      query: ({ teamId, studentId }) => ({
        url: `/teams/${teamId}/roster/add`,
        method: "POST",
        body: { studentId },
      }),
      invalidatesTags: (_r, _e, { teamId }) => [
        { type: "Team", id: teamId },
        "Team",
        { type: "Student", id: "LIST" },
      ],
    }),
    removeStudentFromTeam: builder.mutation<void, { teamId: string; studentId: string }>({
      query: ({ teamId, studentId }) => ({
        url: `/teams/${teamId}/roster/remove`,
        method: "POST",
        body: { studentId },
      }),
      invalidatesTags: (_r, _e, { teamId }) => [
        { type: "Team", id: teamId },
        "Team",
        { type: "Student", id: "LIST" },
      ],
    }),
  }),
});

export const {
  useListTeamsQuery,
  useGetTeamByIdQuery,
  useCreateTeamMutation,
  useUpdateTeamMutation,
  useDeleteTeamMutation,
  useSaveFormationPresetMutation,
  useDeleteFormationPresetMutation,
  useSaveTacticalGroupsMutation,
  useAddStudentToTeamMutation,
  useRemoveStudentFromTeamMutation,
} = teamsApi;