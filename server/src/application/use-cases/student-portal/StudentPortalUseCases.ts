// src/application/use-cases/student-portal/StudentPortalUseCases.ts
import { StudentModel } from "../../../infrastructure/database/models/Student.model";
import { AttendanceModel } from "../../../infrastructure/database/models/Attendance.model";
import { FeeModel } from "../../../infrastructure/database/models/Fee.model";
import { PerformanceModel } from "../../../infrastructure/database/models/Performance.model";
import { CoachRemarkModel } from "../../../infrastructure/database/models/CoachRemark.model";
import { SessionModel } from "../../../infrastructure/database/models/Session.model";
import { NotFoundError, ForbiddenError } from "../../../shared/errors/AppError";
import { getFeeDisplayTitle, getFeeCategoryLabel, getInstallmentDisplayLabel } from "../../../shared/utils/feeDisplay";

export class StudentPortalUseCases {
  /** Every method here resolves the Student doc via the logged-in user's own
   *  account (userId), never a path param — a student can only ever see
   *  their own record, there is no id to tamper with. */

  private async getOwnStudentRecord(userId: string) {
    const student = await StudentModel.findOne({
      userId,
      deletedAt: { $exists: false },
    })
      .populate("teamId", "name ageGroup")
      .populate("coachId", "firstName lastName")
      .lean();
    if (!student) {
      throw new NotFoundError("No student record linked to this account yet");
    }
    return student;
  }

  async getMyProfile(userId: string) {
    return this.getOwnStudentRecord(userId);
  }

  async getMyDashboard(userId: string) {
    const student = await this.getOwnStudentRecord(userId);

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayEnd = new Date();
    todayEnd.setHours(23, 59, 59, 999);

    const [todayAttendance, fees, recentRemarks] = await Promise.all([
      AttendanceModel.findOne({
        studentId: student._id,
        sessionDate: { $gte: todayStart, $lte: todayEnd },
      }).lean(),
      FeeModel.find({ studentId: student._id }).lean(),
      CoachRemarkModel.find({ studentId: student._id }).sort({ createdAt: -1 }).limit(3).lean(),
    ]);

    const now = new Date();
    const in14Days = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const upcomingFees: {
      installmentNumber: number;
      feeType: string;
      feeTitle: string;
      feeCategory: string;
      itemLabel: string;
      amount: number;
      dueDate: Date;
      currency: string;
    }[] = [];
    const overdueFees: {
      installmentNumber: number;
      feeType: string;
      feeTitle: string;
      feeCategory: string;
      itemLabel: string;
      amount: number;
      dueDate: Date;
      currency: string;
    }[] = [];

    for (const fee of fees) {
      const feeTitle = getFeeDisplayTitle(fee);
      const feeCategory = getFeeCategoryLabel(fee);
      for (const inst of fee.installments) {
        if (inst.status === "paid" || inst.status === "refunded") continue;
        const entry = {
          installmentNumber: inst.installmentNumber,
          feeType: fee.feeType,
          feeTitle,
          feeCategory,
          itemLabel: getInstallmentDisplayLabel(fee, inst),
          amount: inst.amount - inst.paidAmount,
          dueDate: inst.dueDate,
          currency: fee.currency || "INR",
        };
        if (inst.dueDate < now) overdueFees.push(entry);
        else if (inst.dueDate <= in14Days) upcomingFees.push(entry);
      }
    }

    return {
      profile: {
        id: student._id.toString(),
        firstName: student.firstName,
        lastName: student.lastName,
        photo: student.photo,
        attendancePercentage: student.attendancePercentage,
        overallRating: student.overallRating,
        team: student.teamId,
        position: student.position,
        positions: student.positions,
        jerseyNumber: student.jerseyNumber,
        dateOfBirth: student.dateOfBirth,
        nationality: student.nationality,
        ageGroup: student.ageGroup,
        guardian: student.guardian,
        medicalInfo: {
          emergencyContactName: student.medicalInfo?.emergencyContactName,
          emergencyContactPhone: student.medicalInfo?.emergencyContactPhone,
        },
        publicProfileToken: student.publicProfileToken,
        publicProfileEnabled: student.publicProfileEnabled,
        publicProfileSettings: student.publicProfileSettings,
        franchiseId: student.franchiseId ? student.franchiseId.toString() : null,
      },

      todayStatus: todayAttendance?.status ?? null,
      upcomingFees,
      overdueFees,
      recentRemarks,
    };
  }

  async updateMyProfile(
    userId: string,
    dto: {
      firstName?: string;
      lastName?: string;
      dateOfBirth?: string;
      nationality?: string;
      position?: string;
      positions?: string[];
      jerseyNumber?: number;
      photo?: string;
      guardian?: { name?: string; phone?: string; email?: string };
      emergencyContactName?: string;
      emergencyContactPhone?: string;
      bio?: string;
      preferredFoot?: string;
    },
  ) {
    const student = await StudentModel.findOne({
      userId,
      deletedAt: { $exists: false },
    });
    if (!student) {
      throw new NotFoundError("No student record linked to this account yet");
    }

    if (student.franchiseId) {
      throw new ForbiddenError(
        "Profile editing is disabled for academy-enrolled students. Your academy administers all player records. Please contact your coach or manager to update any information.",
      );
    }

    if (dto.firstName) student.firstName = dto.firstName.trim();
    if (dto.lastName) student.lastName = dto.lastName.trim();
    if (dto.nationality !== undefined) {
      student.nationality = dto.nationality.trim() || undefined;
    }
    if (dto.position) {
      student.position = dto.position;
      student.positions = [dto.position];
    }
    if (dto.positions && dto.positions.length > 0) {
      student.positions = dto.positions;
      student.position = dto.positions[0];
    }
    if (dto.jerseyNumber !== undefined) student.jerseyNumber = dto.jerseyNumber;
    if (dto.photo !== undefined) student.photo = dto.photo;

    if (dto.dateOfBirth) {
      const dob = new Date(dto.dateOfBirth);
      if (!isNaN(dob.getTime())) {
        student.dateOfBirth = dob;
        const today = new Date();
        let age = today.getFullYear() - dob.getFullYear();
        const m = today.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
        student.ageGroup = `U-${Math.max(6, Math.min(25, age + 1))}`;
      }
    }

    if (dto.guardian) {
      student.guardian = {
        name: dto.guardian.name || student.guardian.name,
        phone: dto.guardian.phone || student.guardian.phone,
        email: dto.guardian.email || student.guardian.email,
      };
    }

    if (dto.emergencyContactName || dto.emergencyContactPhone) {
      student.medicalInfo.emergencyContactName =
        dto.emergencyContactName || student.medicalInfo.emergencyContactName;
      student.medicalInfo.emergencyContactPhone =
        dto.emergencyContactPhone || student.medicalInfo.emergencyContactPhone;
    }

    if (dto.bio !== undefined || dto.preferredFoot !== undefined) {
      student.publicProfileSettings = {
        ...(student.publicProfileSettings || {}),
        bio: dto.bio !== undefined ? dto.bio : student.publicProfileSettings?.bio,
        preferredFoot:
          dto.preferredFoot !== undefined
            ? dto.preferredFoot
            : student.publicProfileSettings?.preferredFoot,
      };
    }

    await student.save();
    return this.getMyDashboard(userId);
  }

  async updateMyPublicProfileSettings(
    userId: string,
    dto: {
      enabled?: boolean;
      settings?: {
        showPhoto?: boolean;
        showPosition?: boolean;
        showJerseyNumber?: boolean;
        showAgeGroup?: boolean;
        showRating?: boolean;
        showTeam?: boolean;
        bio?: string;
        preferredFoot?: string;
      };
    },
  ) {
    const student = await StudentModel.findOne({
      userId,
      deletedAt: { $exists: false },
    });
    if (!student) {
      throw new NotFoundError("No student record linked to this account yet");
    }

    if (dto.enabled !== undefined) {
      student.publicProfileEnabled = dto.enabled;
    }

    if (dto.settings) {
      student.publicProfileSettings = {
        ...(student.publicProfileSettings || {}),
        ...dto.settings,
      };
    }

    await student.save();
    return {
      publicProfileEnabled: student.publicProfileEnabled,
      publicProfileSettings: student.publicProfileSettings,
    };
  }

  async getMyAttendance(userId: string, month?: string) {
    const student = await this.getOwnStudentRecord(userId);

    const query: Record<string, unknown> = { studentId: student._id };
    if (month) {
      const [year, mon] = month.split("-").map(Number);
      query.sessionDate = {
        $gte: new Date(year, mon - 1, 1),
        $lte: new Date(year, mon, 0, 23, 59, 59, 999),
      };
    }

    const records = await AttendanceModel.find(query).sort({ sessionDate: -1 }).lean();
    const present = records.filter((r) => r.status === "present" || r.status === "late").length;

    return {
      records,
      summary: {
        total: records.length,
        present,
        absent: records.filter((r) => r.status === "absent").length,
        late: records.filter((r) => r.status === "late").length,
        excused: records.filter((r) => r.status === "excused").length,
        percentage: records.length ? Math.round((present / records.length) * 100) : 0,
      },
    };
  }

  async getMyFees(userId: string) {
    const student = await this.getOwnStudentRecord(userId);
    return FeeModel.find({ studentId: student._id }).sort({ createdAt: -1 }).lean();
  }

  async getMyPerformance(userId: string) {
    const student = await this.getOwnStudentRecord(userId);
    const [performance, remarks] = await Promise.all([
      PerformanceModel.find({ studentId: student._id }).sort({ createdAt: -1 }).limit(20).lean(),
      CoachRemarkModel.find({ studentId: student._id }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    return { performance, remarks };
  }

  async getMySessions(userId: string): Promise<any[]> {
    const student = await this.getOwnStudentRecord(userId);
    if (!student.franchiseId) return [];

    const conditions: Array<Record<string, unknown>> = [
      { playerIds: student._id },
      { rosterPlayerIds: student._id },
    ];
    const studentTeams = [
      ...(student.teamId ? [typeof student.teamId === "object" && student.teamId !== null && "_id" in student.teamId ? (student.teamId as any)._id : student.teamId] : []),
      ...(Array.isArray((student as any).teamIds) ? (student as any).teamIds : []),
    ];
    for (const tId of studentTeams) {
      conditions.push({ targetType: "team", teamId: tId });
    }
    if (student.ageGroup && student.franchiseId) {
      conditions.push(
        { franchiseId: student.franchiseId, targetType: "category", category: student.ageGroup },
        { franchiseId: student.franchiseId, targetType: "category", categories: student.ageGroup },
      );
    }

    const today = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const todayStr = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;

    // Upcoming sessions: from today onwards
    const upcomingFilter: Record<string, unknown> = {
      deletedAt: { $exists: false },
      date: { $gte: todayStr },
      status: { $ne: "cancelled" },
      $or: conditions,
    };

    const upcomingSessions = await SessionModel.find(upcomingFilter)
      .populate("teamId", "name")
      .populate("coachId", "firstName lastName")
      .sort({ date: 1, startTime: 1 })
      .limit(30)
      .lean();

    // Past sessions: only those the student actually attended
    const attendedRecords = await AttendanceModel.find({
      studentId: student._id,
      sessionId: { $exists: true },
    })
      .select("sessionId status")
      .sort({ sessionDate: -1 })
      .limit(30)
      .lean();

    const attendedSessionIds = attendedRecords.map((a) => a.sessionId);
    const attendedMap = new Map(
      attendedRecords.map((a) => [a.sessionId?.toString(), a.status])
    );

    const pastSessions = attendedSessionIds.length
      ? await SessionModel.find({
          _id: { $in: attendedSessionIds },
          deletedAt: { $exists: false },
        })
          .populate("teamId", "name")
          .populate("coachId", "firstName lastName")
          .sort({ date: -1 })
          .lean()
      : [];

    // Build upcoming attendance map to mark already-attended upcoming sessions
    const upcomingSessionIds = upcomingSessions.map((s) => s._id);
    const upcomingAttendance = upcomingSessionIds.length
      ? await AttendanceModel.find({
          studentId: student._id,
          sessionId: { $in: upcomingSessionIds },
        })
          .select("sessionId status")
          .lean()
      : [];
    const upcomingAttendanceMap = new Map(
      upcomingAttendance.map((a) => [a.sessionId?.toString(), a.status])
    );

    const mapSession = (s: any, isPast = false) => {
      const teamName = s.targetType === "category"
        ? (s.category || (Array.isArray(s.categories) ? s.categories.join(", ") : "Category"))
        : (s.teamId?.name || "Team");

      const coachName = s.coachId
        ? `${s.coachId.firstName} ${s.coachId.lastName}`
        : undefined;

      const isMarked = isPast || s.status === "completed" || upcomingAttendanceMap.has(s._id.toString());
      const attendanceStatus = isPast
        ? (attendedMap.get(s._id.toString()) || null)
        : (upcomingAttendanceMap.get(s._id.toString()) || null);

      return {
        ...s,
        id: s._id.toString(),
        teamName,
        coachName,
        isMarked,
        attendanceStatus,
      };
    };

    const mappedUpcoming = upcomingSessions.map((s) => mapSession(s, false));
    const mappedPast = pastSessions.map((s) => mapSession(s, true));

    return [...mappedUpcoming, ...mappedPast];
  }
}
