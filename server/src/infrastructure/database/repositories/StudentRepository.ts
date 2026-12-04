import { IStudentRepository } from "../../../domain/repositories/IStudentRepository";
import { StudentModel, StudentDocument } from "../models/Student.model";
import { TeamModel } from "../models/Team.model";
import {
  PerformanceModel,
  PerformanceDocument,
} from "../models/Performance.model";
import {
  AttendanceModel,
  AttendanceDocument,
} from "../models/Attendance.model";
import {
  CoachRemarkModel,
  CoachRemarkDocument,
} from "../models/CoachRemark.model";
import { StudentEntity } from "../../../domain/entities/Student.entity";
import { FilterQuery } from "mongoose";

export class StudentRepository implements IStudentRepository {
  // Student CRUD
  async create(data: Partial<StudentEntity>): Promise<StudentEntity> {
    const doc = await StudentModel.create(data);
    return this.toEntity(doc);
  }

  async findById(
    id: string,
    options?: { includeDeleted?: boolean },
  ): Promise<StudentEntity | null> {
    const query = StudentModel.findById(id);
    if (options?.includeDeleted !== false) {
      query.setOptions({ includeDeleted: true });
    }
    const doc = await query.lean();
    if (!doc) return null;
    const activeTeamIds = await this.getActiveTeamIdSet([doc]);
    return this.toEntity(doc, activeTeamIds);
  }

  async findAll(
    filter: any,
    page: number,
    limit: number,
    options?: { includeDeleted?: boolean },
  ): Promise<{ items: StudentEntity[]; total: number }> {
    const query: FilterQuery<StudentDocument> = { ...filter };
    const queryOptions = options?.includeDeleted ? { includeDeleted: true } : {};
    const [items, total] = await Promise.all([
      StudentModel.find(query)
        .populate("franchiseId", "name")
        .setOptions(queryOptions)
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      StudentModel.countDocuments(query).setOptions(queryOptions),
    ]);
    const activeTeamIds = await this.getActiveTeamIdSet(items);
    return { items: items.map((doc) => this.toEntity(doc, activeTeamIds)), total };
  }

  async update(
    id: string,
    data: Partial<StudentEntity>,
  ): Promise<StudentEntity | null> {
    const doc = await StudentModel.findByIdAndUpdate(id, data, {
      new: true,
    })
      .setOptions({ includeDeleted: true })
      .lean();
    return doc ? this.toEntity(doc) : null;
  }

  async delete(id: string): Promise<boolean> {
    const result = await StudentModel.findByIdAndUpdate(id, {
      deletedAt: new Date(),
      isActive: false,
    });
    return !!result;
  }

  async findDeletedById(id: string): Promise<StudentEntity | null> {
    const doc = await StudentModel.findOne({
      _id: id,
      $or: [{ deletedAt: { $exists: true } }, { status: "dropped_out" }],
    })
      .setOptions({ includeDeleted: true })
      .lean();
    return doc ? this.toEntity(doc) : null;
  }

  async restore(id: string): Promise<StudentEntity | null> {
    const doc = await StudentModel.findOneAndUpdate(
      {
        _id: id,
        $or: [{ deletedAt: { $exists: true } }, { status: "dropped_out" }],
      },
      {
        $unset: { deletedAt: 1 },
        $set: { isActive: true, status: "active" },
      },
      { new: true },
    )
      .setOptions({ includeDeleted: true })
      .lean();
    return doc ? this.toEntity(doc) : null;
  }

  // Performance
  async addPerformance(
    data: Partial<PerformanceDocument>,
  ): Promise<PerformanceDocument> {
    return await PerformanceModel.create(data);
  }

  async getPerformanceHistory(
    studentId: string,
    limit = 30,
  ): Promise<PerformanceDocument[]> {
    return await PerformanceModel.find({ studentId })
      .populate("sessionId", "title date startTime endTime location type notes")
      .populate("coachId", "firstName lastName")
      .sort({ sessionDate: -1 })
      .limit(limit);
  }

  // Attendance
  async markAttendance(
    data: Partial<AttendanceDocument>,
  ): Promise<AttendanceDocument> {
    return await AttendanceModel.create(data);
  }

  async getAttendanceHistory(
    studentId: string,
    limit = 30,
  ): Promise<AttendanceDocument[]> {
    return await AttendanceModel.find({ studentId })
      .sort({ sessionDate: -1 })
      .limit(limit);
  }

  // Coach Remarks
  async addRemark(
    data: Partial<CoachRemarkDocument>,
  ): Promise<CoachRemarkDocument> {
    return await CoachRemarkModel.create(data);
  }

  async getRemarks(studentId: string): Promise<CoachRemarkDocument[]> {
    return await CoachRemarkModel.find({ studentId })
      .populate("coachId", "firstName lastName")
      .sort({ date: -1 });
  }

  private async getActiveTeamIdSet(docs: any[]): Promise<Set<string>> {
    const teamIds = new Set<string>();
    for (const doc of docs) {
      if (doc?.teamId) teamIds.add(doc.teamId.toString());
      if (Array.isArray(doc?.teamIds)) {
        for (const tid of doc.teamIds) {
          if (tid) teamIds.add(tid.toString());
        }
      }
    }
    if (teamIds.size === 0) return new Set();
    const active = await TeamModel.find({
      _id: { $in: Array.from(teamIds) },
      deletedAt: { $exists: false },
    })
      .select("_id")
      .lean();
    return new Set(active.map((t) => t._id.toString()));
  }

  private toEntity(doc: any, activeTeamIds?: Set<string>): StudentEntity {
    const rawTeamIds = Array.from(
      new Set([
        ...(Array.isArray(doc.teamIds) ? doc.teamIds.map((id: any) => id.toString()) : []),
        ...(doc.teamId ? [doc.teamId.toString()] : []),
      ]),
    );
    const filteredTeamIds = activeTeamIds
      ? rawTeamIds.filter((tid) => activeTeamIds.has(tid))
      : rawTeamIds;
    const rawPrimaryTeamId = doc.teamId?.toString();
    const filteredPrimaryTeamId =
      rawPrimaryTeamId && (!activeTeamIds || activeTeamIds.has(rawPrimaryTeamId))
        ? rawPrimaryTeamId
        : filteredTeamIds[0];

    return {
      id: doc._id.toString(),
      userId: doc.userId.toString(),
      franchiseId: doc.franchiseId?._id?.toString() || doc.franchiseId?.toString() || "",
      franchiseName: doc.franchiseId && typeof doc.franchiseId === "object" ? doc.franchiseId.name : undefined,
      franchise: doc.franchiseId && typeof doc.franchiseId === "object" ? {
        id: doc.franchiseId._id?.toString() || doc.franchiseId.toString(),
        name: doc.franchiseId.name,
      } : undefined,
      teamId: filteredPrimaryTeamId,
      teamIds: filteredTeamIds,
      coachId: doc.coachId?.toString(),
      guardianIds: doc.guardianIds?.map((id: any) => id.toString()) || [],
      guardian: doc.guardian,
      firstName: doc.firstName,
      lastName: doc.lastName,
      dateOfBirth: doc.dateOfBirth,
      nationality: doc.nationality,
      ageGroup: doc.ageGroup,
      jerseyNumber: doc.jerseyNumber,
      jerseySize: doc.jerseySize,
      position: doc.position,
      positions: doc.positions || (doc.position ? [doc.position] : []),
      photo: doc.photo,
      medicalInfo: doc.medicalInfo,
      enrollmentDate: doc.enrollmentDate,
      isActive: doc.isActive,
      status: doc.status ?? "active",
      attendancePercentage: doc.attendancePercentage,
      overallRating: doc.overallRating,
      selectionStatus: doc.selectionStatus,
      selectionPhase: doc.selectionPhase,
      selectionFeedback: doc.selectionFeedback,
      transferStatus: doc.transferStatus,
      transferPrice: doc.transferPrice,
      transferListedAt: doc.transferListedAt,
      transferNote: doc.transferNote,
      publicProfileToken: doc.publicProfileToken,
      publicProfileEnabled: doc.publicProfileEnabled,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      deletedAt: doc.deletedAt,
    };
  }
}