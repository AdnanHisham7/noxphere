import { Request, Response, NextFunction } from "express";
import { TeamUseCases } from "../../../application/use-cases/team/TeamUseCases";
import { ResponseHandler } from "../../../shared/utils/ResponseHandler";
import { BadRequestError } from "../../../shared/errors/AppError";

export class TeamController {
  constructor(private teamUseCases: TeamUseCases) {}

  create = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name, ageGroup, teamFormat, franchiseId, academyId, coachId, description, logoUrl, bannerUrl, primaryColor, secondaryColor } = req.body;
      const resolvedAcademyId = academyId || (req.user as any)?.academyId;
      if (!name || !ageGroup || (!franchiseId && !resolvedAcademyId)) {
        throw new BadRequestError("name, ageGroup and either franchiseId or academyId are required");
      }
      const team = await this.teamUseCases.createTeam({
        name,
        ageGroup,
        teamFormat,
        franchiseId,
        academyId: resolvedAcademyId,
        coachId,
        description,
        logoUrl,
        bannerUrl,
        primaryColor,
        secondaryColor,
      });
      ResponseHandler.created(res, team, "Team created");
    } catch (err) {
      next(err);
    }
  };

  list = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { franchiseId, academyId } = req.query;
      const resolvedAcademyId = (academyId as string) || (req.user as any)?.academyId;
      if (!franchiseId && !resolvedAcademyId) {
        throw new BadRequestError("franchiseId or academyId is required");
      }
      const teams = await this.teamUseCases.listTeams({
        franchiseId: franchiseId as string | undefined,
        academyId: resolvedAcademyId,
      });
      ResponseHandler.success(res, teams, "Teams retrieved");
    } catch (err) {
      next(err);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const team = await this.teamUseCases.getTeamById(req.params.id);
      ResponseHandler.success(res, team, "Team retrieved");
    } catch (err) {
      next(err);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const team = await this.teamUseCases.updateTeam(req.params.id, req.body);
      ResponseHandler.success(res, team, "Team updated");
    } catch (err) {
      next(err);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.teamUseCases.deleteTeam(req.params.id);
      ResponseHandler.noContent(res, "Team deleted");
    } catch (err) {
      next(err);
    }
  };

  saveFormationPreset = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { id: presetId, label, formationType, teamFormat, squad, groups } = req.body;
      if (!presetId || !label || !formationType || !squad) {
        throw new BadRequestError("id, label, formationType, and squad are required");
      }
      const preset = await this.teamUseCases.saveFormationPreset(id, {
        id: presetId,
        label,
        formationType,
        teamFormat,
        squad,
        groups,
      });
      ResponseHandler.success(res, preset, "Formation preset saved");
    } catch (err) {
      next(err);
    }
  };

  saveTacticalGroups = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { groups } = req.body;
      if (!Array.isArray(groups)) {
        throw new BadRequestError("groups array is required");
      }
      const saved = await this.teamUseCases.saveTacticalGroups(id, groups);
      ResponseHandler.success(res, saved, "Tactical groups saved");
    } catch (err) {
      next(err);
    }
  };

  deleteFormationPreset = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id, presetId } = req.params;
      await this.teamUseCases.deleteFormationPreset(id, presetId);
      ResponseHandler.noContent(res, "Formation preset deleted");
    } catch (err) {
      next(err);
    }
  };

  addStudentToRoster = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { studentId } = req.body;
      if (!studentId) {
        throw new BadRequestError("studentId is required");
      }
      await this.teamUseCases.addStudentToTeam(id, studentId);
      ResponseHandler.success(res, { success: true }, "Player added to squad");
    } catch (err) {
      next(err);
    }
  };

  removeStudentFromRoster = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const { studentId } = req.body;
      if (!studentId) {
        throw new BadRequestError("studentId is required");
      }
      await this.teamUseCases.removeStudentFromTeam(id, studentId);
      ResponseHandler.success(res, { success: true }, "Player removed from squad");
    } catch (err) {
      next(err);
    }
  };
}