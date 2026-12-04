export interface MedicalInfo {
  bloodGroup?: string;
  allergies?: string[];
  medicalConditions?: string[];
  emergencyContactName: string;
  emergencyContactPhone: string;
  medicalCondition?: string;
  medicalNotes?: string;
  medicalReportUrl?: string;
  medicalCertificateUrl?: string;
  scanReportUrl?: string;
  pdfAttachmentUrl?: string;
  imageAttachmentUrl?: string;
  docAttachmentUrl?: string;
}

export interface GuardianInfo {
  name: string;
  phone: string;
  email: string;
}

export type SelectionStatus =
  | "pending"
  | "shortlisted"
  | "on_hold"
  | "selected"
  | "not_selected"
  | "released";
export type TransferStatus = "not_listed" | "listed" | "sold";
export type StudentStatus =
  | "active"
  | "inactive"
  | "on_leave"
  | "graduated"
  | "dropped_out";

export interface PublicProfileSettings {
  showPhoto?: boolean;
  showPosition?: boolean;
  showJerseyNumber?: boolean;
  showAgeGroup?: boolean;
  showRating?: boolean;
  showTeam?: boolean;
  bio?: string;
  preferredFoot?: string;
}

export interface StudentEntity {
  id: string;
  userId: string;
  franchiseId?: string;
  franchiseName?: string;
  franchise?: { id: string; name: string };
  teamId?: string;
  teamIds?: string[];
  coachId?: string;
  guardianIds: string[]; // additional guardian users (if any)
  guardian: GuardianInfo; // primary guardian contact
  firstName: string;
  lastName: string;
  dateOfBirth: Date;
  nationality?: string;
  ageGroup: string;
  jerseyNumber?: number;
  jerseySize?: string;
  position?: string;
  positions?: string[];
  photo?: string;
  medicalInfo: MedicalInfo;
  enrollmentDate: Date;
  isActive: boolean;
  status: StudentStatus;
  attendancePercentage: number;
  overallRating: number;
  selectionStatus: SelectionStatus;
  selectionPhase?: string;
  selectionFeedback?: string;
  transferStatus: TransferStatus;
  transferPrice?: number;
  transferListedAt?: Date;
  transferNote?: string;
  publicProfileToken: string;
  publicProfileEnabled: boolean;
  publicProfileSettings?: PublicProfileSettings;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}