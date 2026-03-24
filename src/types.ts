export type Role = 'super_admin' | 'unit_admin' | 'director' | 'hod';
export type DutyStatus = 'pending' | 'confirmed' | 'rejected' | 'completed' | 'skipped';
export type LeaveType = 'leave' | 'trip';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';

export interface Unit {
  id: string;
  name: string;
  address?: string;
  isActive: boolean;
  createdAt: number;
}

export interface HOD {
  uid: string;
  unitId: string;
  name: string;
  email: string;
  username?: string;
  password?: string;
  phone?: string;
  department: string;
  role: Role;
  isActive: boolean;
  order?: number;
}

export interface Duty {
  id?: string;
  unitId: string;
  date: string; // ISO YYYY-MM-DD
  hodId: string;
  status: DutyStatus;
  notes?: string;
  swapRequestId?: string;
}

export interface Leave {
  id?: string;
  unitId: string;
  hodId: string;
  startDate: string;
  endDate: string;
  type: LeaveType;
  status: ApprovalStatus;
  reason?: string;
}

export interface SwapRequest {
  id?: string;
  unitId: string;
  requesterId: string;
  targetId: string;
  dutyId: string;
  status: ApprovalStatus;
  createdAt: number;
}

export interface Settings {
  unitId: string;
  dutyDays: number[]; // 0-6
  holidays: string[]; // ISO YYYY-MM-DD
  currentCycleIndex: number;
}
