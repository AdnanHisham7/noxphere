import mongoose from "mongoose";
import { TeamModel } from "../../../infrastructure/database/models/Team.model";
import { StudentModel } from "../../../infrastructure/database/models/Student.model";
import { FranchiseModel } from "../../../infrastructure/database/models/Franchise.model";
import { NotFoundError, BadRequestError } from "../../../shared/errors/AppError";

export interface CreateTeamInput {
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

export interface UpdateTeamInput {
  name?: string;
  ageGroup?: string;
  teamFormat?: string;
  franchiseId?: string;
  coachId?: string;
  description?: string;
  logoUrl?: string;
  bannerUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
}

export interface TacticalGroupInput {
  id: string;
  name: string;
  teamFormat: string;
  formationType: string;
  squad: Record<string, string>;
  subs: string[];
  x: number;
  y: number;
}

export interface FormationPresetInput {
  id: string;
  label: string;
  formationType: string;
  teamFormat?: string;
  squad: Record<string, string>;
  groups?: TacticalGroupInput[];
}

function normalizeSquadMap(squad: unknown): Record<string, string> {
  if (squad instanceof Map) {
    return Object.fromEntries(squad);
  }
  if (squad && typeof squad === "object") {
    return { ...(squad as Record<string, string>) };
  }
  return {};
}

function normalizeTacticalGroup(g: any): TacticalGroupInput {
  return {
    id: String(g.id),
    name: String(g.name || "Group A"),
    teamFormat: String(g.teamFormat || "11s"),
    formationType: String(g.formationType || "4-2-3-1"),
    squad: normalizeSquadMap(g.squad),
    subs: Array.isArray(g.subs) ? g.subs.map(String) : [],
    x: typeof g.x === "number" ? g.x : 40,
    y: typeof g.y === "number" ? g.y : 40,
  };
}

export class TeamUseCases {
  async createTeam(input: CreateTeamInput) {
    let academyId = input.academyId;
    const franchiseId = input.franchiseId;
    if (!academyId && franchiseId) {
      const franchise = await FranchiseModel.findById(franchiseId).select("academyId").lean();
      if (franchise) {
        academyId = franchise.academyId.toString();
      }
    }
    const team = await TeamModel.create({
      ...input,
      franchiseId: franchiseId ? new mongoose.Types.ObjectId(franchiseId) : undefined,
      academyId: academyId ? new mongoose.Types.ObjectId(academyId) : undefined,
    });
    return team.toJSON();
  }

  async listTeams(filter: { franchiseId?: string; academyId?: string }) {
    if (!filter.franchiseId && !filter.academyId) {
      throw new BadRequestError("franchiseId or academyId is required");
    }
    let query: Record<string, unknown> = { deletedAt: { $exists: false } };

    // If a specific branch is selected, filter strictly by that branch
    if (filter.franchiseId && filter.franchiseId !== "all") {
      query.franchiseId = new mongoose.Types.ObjectId(filter.franchiseId);
    } else if (filter.academyId) {
      // Academy Overview (all branches): list all teams across all branches in this academy
      const franchises = await FranchiseModel.find({ academyId: filter.academyId }).select("_id").lean();
      const franchiseIds = franchises.map((f) => f._id);
      query.$or = [
        { academyId: new mongoose.Types.ObjectId(filter.academyId) },
        { franchiseId: { $in: franchiseIds } },
      ];
    }

    const teams = await TeamModel.find(query)
      .populate("coachId", "firstName lastName")
      .populate("franchiseId", "name")
      .populate("academyId", "name")
      .sort({ name: 1 })
      .lean();

    if (teams.length === 0) {
      return [];
    }

    const teamObjectIds = teams.map((t) => t._id);
    const counts = await StudentModel.aggregate([
      {
        $match: {
          $or: [
            { teamId: { $in: teamObjectIds } },
            { teamIds: { $in: teamObjectIds } },
          ],
          deletedAt: { $exists: false },
        },
      },
      {
        $project: {
          allTeams: {
            $setUnion: [
              { $ifNull: ["$teamIds", []] },
              { $cond: [{ $ifNull: ["$teamId", false] }, ["$teamId"], []] },
            ],
          },
        },
      },
      { $unwind: "$allTeams" },
      { $match: { allTeams: { $in: teamObjectIds } } },
      { $group: { _id: "$allTeams", count: { $sum: 1 } } },
    ]);
    const countMap = new Map(counts.map((c) => [c._id.toString(), c.count]));

    return teams.map((t: any) => ({
      id: t._id.toString(),
      name: t.name,
      ageGroup: t.ageGroup,
      teamFormat: t.teamFormat || "11s",
      academyId: t.academyId?._id?.toString() || t.academyId?.toString(),
      franchiseId: t.franchiseId?._id?.toString() || t.franchiseId?.toString(),
      franchise: t.franchiseId && typeof t.franchiseId === 'object' ? {
        id: t.franchiseId._id.toString(),
        name: t.franchiseId.name
      } : undefined,
      coach: t.coachId,
      description: t.description,
      logoUrl: t.logoUrl,
      bannerUrl: t.bannerUrl,
      primaryColor: t.primaryColor,
      secondaryColor: t.secondaryColor,
      studentCount: countMap.get(t._id.toString()) ?? 0,
    }));
  }

  async getTeamById(id: string): Promise<Record<string, unknown>> {
    const team = await TeamModel.findOne({ _id: id, deletedAt: { $exists: false } })
      .populate("coachId", "firstName lastName")
      .populate("franchiseId", "name")
      .populate("academyId", "name")
      .lean();
    if (!team) throw new NotFoundError("Team not found");

    const teamObjId = new mongoose.Types.ObjectId(id);
    const students = await StudentModel.find({
      $or: [{ teamId: teamObjId }, { teamIds: teamObjId }],
      deletedAt: { $exists: false },
    })
      .select("firstName lastName photo jerseyNumber position attendancePercentage overallRating teamId teamIds franchiseId")
      .populate("franchiseId", "name")
      .lean();

    // Collect all referenced team IDs so deleted teams are never counted in squad badges
    const referencedTeamIdSet = new Set<string>();
    for (const s of students as any[]) {
      if (s.teamId) referencedTeamIdSet.add(s.teamId.toString());
      if (Array.isArray(s.teamIds)) {
        for (const tid of s.teamIds) {
          if (tid) referencedTeamIdSet.add(tid.toString());
        }
      }
    }
    const activeTeams = referencedTeamIdSet.size > 0
      ? await TeamModel.find({
          _id: { $in: Array.from(referencedTeamIdSet) },
          deletedAt: { $exists: false },
        })
          .select("_id")
          .lean()
      : [];
    const activeTeamIds = new Set(activeTeams.map((t) => t._id.toString()));

    const formattedStudents = students.map((s: any) => {
      const cleanTeamIds = Array.from(
        new Set([
          ...(s.teamId ? [s.teamId.toString()] : []),
          ...(Array.isArray(s.teamIds) ? s.teamIds.map((t: any) => t.toString()) : []),
        ]),
      ).filter((tid) => activeTeamIds.has(tid));

      const cleanPrimaryTeamId =
        s.teamId && activeTeamIds.has(s.teamId.toString())
          ? s.teamId.toString()
          : cleanTeamIds[0] || undefined;

      return {
        ...s,
        _id: s._id.toString(),
        teamId: cleanPrimaryTeamId,
        teamIds: cleanTeamIds,
        franchiseId: s.franchiseId?._id?.toString() || s.franchiseId?.toString(),
        franchise: s.franchiseId && typeof s.franchiseId === "object" ? {
          id: s.franchiseId._id?.toString() || s.franchiseId.toString(),
          name: s.franchiseId.name,
        } : undefined,
        branchName: s.franchiseId && typeof s.franchiseId === "object" ? s.franchiseId.name : undefined,
      };
    });

    // Normalize formationPresets: squad stored as Mongoose Map, convert to plain object
    const formationPresets = ((team as any).formationPresets ?? []).map((fp: any) => ({
      id: fp.id,
      label: fp.label,
      formationType: fp.formationType,
      teamFormat: fp.teamFormat || "11s",
      squad: normalizeSquadMap(fp.squad),
      ...(Array.isArray(fp.groups) && fp.groups.length > 0
        ? { groups: fp.groups.map(normalizeTacticalGroup) }
        : {}),
    }));

    const tacticalGroups = ((team as any).tacticalGroups ?? []).map(normalizeTacticalGroup);

    return {
      ...team,
      id: team._id.toString(),
      teamFormat: (team as any).teamFormat || "11s",
      students: formattedStudents,
      formationPresets,
      tacticalGroups,
    };
  }

  async updateTeam(id: string, input: UpdateTeamInput) {
    const updateData: Record<string, unknown> = { ...input };
    if (input.franchiseId !== undefined) {
      if (input.franchiseId) {
        updateData.franchiseId = new mongoose.Types.ObjectId(input.franchiseId);
        const franchise = await FranchiseModel.findById(input.franchiseId).select("academyId").lean();
        if (franchise) {
          updateData.academyId = franchise.academyId;
        }
      } else {
        updateData.franchiseId = null;
      }
    }
    const team = await TeamModel.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: updateData },
      { new: true },
    );
    if (!team) throw new NotFoundError("Team not found");
    return team.toJSON();
  }

  async deleteTeam(id: string) {
    const team = await TeamModel.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
    );
    if (!team) throw new NotFoundError("Team not found");

    const teamObjId = new mongoose.Types.ObjectId(id);
    // Clean up deleted team reference from all students so squad counts stay accurate
    const affectedStudents = await StudentModel.find({
      $or: [{ teamId: teamObjId }, { teamIds: teamObjId }],
    })
      .select("_id teamId teamIds")
      .lean();

    if (affectedStudents.length > 0) {
      const bulkOps = affectedStudents.map((s: any) => {
        const remainingTeamIds = (s.teamIds || []).filter(
          (tid: any) => tid.toString() !== id,
        );
        const update: Record<string, unknown> = {
          $pull: { teamIds: teamObjId },
        };
        if (s.teamId?.toString() === id) {
          update.$set = {
            teamId: remainingTeamIds.length > 0 ? remainingTeamIds[0] : null,
          };
        }
        return {
          updateOne: {
            filter: { _id: s._id },
            update,
          },
        };
      });
      await StudentModel.bulkWrite(bulkOps);
    }
  }

  async saveFormationPreset(teamId: string, preset: FormationPresetInput) {
    const team = await TeamModel.findOne({ _id: teamId, deletedAt: { $exists: false } });
    if (!team) throw new NotFoundError("Team not found");

    // Replace if same id exists, otherwise push
    const presets: any[] = (team as any).formationPresets ?? [];
    const idx = presets.findIndex((p: any) => p.id === preset.id);
    if (idx >= 0) {
      presets[idx] = preset;
    } else {
      presets.push(preset);
    }
    (team as any).formationPresets = presets;
    await team.save();

    return preset;
  }

  async saveTacticalGroups(teamId: string, groups: TacticalGroupInput[]) {
    const team = await TeamModel.findOne({ _id: teamId, deletedAt: { $exists: false } });
    if (!team) throw new NotFoundError("Team not found");

    const normalized = groups.map(normalizeTacticalGroup);
    (team as any).tacticalGroups = normalized;
    await team.save();

    return normalized;
  }

  async deleteFormationPreset(teamId: string, presetId: string) {
    const team = await TeamModel.findOne({ _id: teamId, deletedAt: { $exists: false } });
    if (!team) throw new NotFoundError("Team not found");

    const presets: any[] = (team as any).formationPresets ?? [];
    (team as any).formationPresets = presets.filter((p: any) => p.id !== presetId);
    await team.save();
  }

  async addStudentToTeam(teamId: string, studentId: string) {
    const team = await TeamModel.findOne({ _id: teamId, deletedAt: { $exists: false } });
    if (!team) throw new NotFoundError("Team not found");

    const student = await StudentModel.findOne({ _id: studentId, deletedAt: { $exists: false } });
    if (!student) throw new NotFoundError("Student not found");

    const teamObjId = new mongoose.Types.ObjectId(teamId);
    await StudentModel.findByIdAndUpdate(studentId, {
      $addToSet: { teamIds: teamObjId },
      ...(!student.teamId ? { $set: { teamId: teamObjId } } : {}),
    });
  }

  async removeStudentFromTeam(teamId: string, studentId: string) {
    const student = await StudentModel.findById(studentId);
    if (!student) throw new NotFoundError("Student not found");

    const teamObjId = new mongoose.Types.ObjectId(teamId);
    const remainingTeamIds = (student.teamIds || [])
      .filter((tid: any) => tid.toString() !== teamId);

    const update: Record<string, unknown> = {
      $pull: { teamIds: teamObjId },
    };

    if (student.teamId?.toString() === teamId) {
      update.$set = {
        teamId: remainingTeamIds.length > 0 ? remainingTeamIds[0] : null,
      };
    }

    await StudentModel.findByIdAndUpdate(studentId, update);
  }
}