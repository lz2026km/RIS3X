import { api } from "./client";
import type { UserDto, CreateUserDto, UpdateUserDto } from "../../types/dto";

export type { UserDto, CreateUserDto, UpdateUserDto };

// [G005 P1-4] 医师职称/资历: 与后端 User.title / User.seniority 对应
// seniority 枚举与分级审核规则 (reports/cosign) 保持一致
export type UserSeniority = "resident" | "attending" | "senior" | "chief";

export interface UserCredentialsDto {
  title?: string | null;
  seniority?: UserSeniority | null;
}

export type CreateUserCredentialsDto = CreateUserDto & UserCredentialsDto;
export type UpdateUserCredentialsDto = UpdateUserDto & UserCredentialsDto;

export const userApi = {
  list: (skip = 0, take = 20) =>
    api.get<UserDto[]>(`/users?skip=${skip}&take=${take}`),

  getById: (id: string) => api.get<UserDto>(`/users/${id}`),

  create: (data: CreateUserCredentialsDto) =>
    api.post<UserDto & UserCredentialsDto>("/users", data),

  update: (id: string, data: UpdateUserCredentialsDto) =>
    api.patch<UserDto & UserCredentialsDto>(`/users/${id}`, data),

  delete: (id: string) => api.delete<void>(`/users/${id}`),

  getActivity: (id: string) =>
    api.get<{
      recentActions: Array<{
        action: string;
        timestamp: string;
        details: string;
      }>;
    }>(`/users/${id}/activity`),

  // [G005 Wave2A P1] 重置密码: 后端生成一次性临时密码并返回
  resetPassword: (id: string) =>
    api.post<{ id: string; username: string; temporaryPassword: string }>(
      `/users/${id}/reset-password`,
    ),
};
