export interface CreateLevelDto {
  name: string;
  stylePrompt?: string;
}

export interface UpdateLevelDto {
  name?: string;
  stylePrompt?: string;
}
