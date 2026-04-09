export interface CreateLevelDto {
  name: string;
  stylePrompt?: string;
  themePrompt?: string;
}

export interface UpdateLevelDto {
  name?: string;
  stylePrompt?: string;
  themePrompt?: string;
}
