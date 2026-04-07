export interface NanoBananaConfig {
  apiUrl: string;
  apiKey: string;
}

export interface NanoBananaGenerateParams {
  prompt: string;
  inputImage?: Buffer;
  aspectRatio?: string;
  stylePrompt?: string;
}

export class NanoBananaProvider {
  private config: NanoBananaConfig;

  constructor(config: NanoBananaConfig) {
    this.config = config;
  }

  async generate(params: NanoBananaGenerateParams): Promise<Buffer> {
    const body: Record<string, unknown> = {
      prompt: params.prompt,
      aspect_ratio: params.aspectRatio ?? '16:9',
    };

    if (params.stylePrompt) {
      body.style_prompt = params.stylePrompt;
    }

    if (params.inputImage) {
      body.input_image = params.inputImage.toString('base64');
    }

    const response = await fetch(`${this.config.apiUrl}/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.config.apiKey}`,
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`NanoBanana API error (${response.status}): ${error}`);
    }

    const data = await response.json() as { image: string };
    return Buffer.from(data.image, 'base64');
  }
}
