export interface CreateProjectDto {
  name: string;
  stylePrompt: string;
}

export interface UpdateProjectDto {
  name?: string;
  stylePrompt?: string;
}
