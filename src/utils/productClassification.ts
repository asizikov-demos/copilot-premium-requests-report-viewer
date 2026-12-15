export type ProductCategory =
  | 'Copilot'
  | 'Coding Agent'
  | 'Code Review'
  | 'Spark'
  | 'Code Quality'
  | 'Image Generation';

const IMAGE_GENERATION = 'Image Generation';
const IMAGE_MODEL = /^(?:gpt[ _-]image[ _-]2\.5[ _-]flare|image[ _-]generation(?::.*)?)$/i;
const IMAGE_SKU = /^(?:copilot_)?image_generation_ai_credit$/;

function normalizeProductValue(value?: string): string {
  return value?.trim().toLowerCase() ?? '';
}

export function isImageGenerationUsage(model: string, sku?: string): boolean {
  return IMAGE_MODEL.test(model.trim()) || IMAGE_SKU.test(normalizeProductValue(sku));
}

export function resolveUsageModel(model: string | undefined, sku?: string): string | undefined {
  if (!IMAGE_SKU.test(normalizeProductValue(sku))) return model;
  if (!model?.trim()) return IMAGE_GENERATION;
  // Keep the supplied label without folding SKU-attributed charges into the session model.
  return IMAGE_MODEL.test(model.trim()) ? model : `${IMAGE_GENERATION}: ${model}`;
}

export function isCodingAgentModel(model: string, sku?: string): boolean {
  const normalizedModel = model.toLowerCase();
  const normalizedSku = normalizeProductValue(sku);
  return (normalizedModel.includes('coding agent') || normalizedSku === 'coding_agent_ai_credit')
    && !isImageGenerationUsage(model, sku);
}

export function isCodeReviewModel(model: string): boolean {
  return model.toLowerCase().includes('code review') && !isImageGenerationUsage(model);
}

export function isSparkProduct(product?: string, sku?: string): boolean {
  const normalizedProduct = normalizeProductValue(product);
  const normalizedSku = normalizeProductValue(sku);

  return normalizedProduct === 'spark'
    || normalizedSku === 'spark_ai_credit';
}

export function isCodeQualityProduct(product?: string, sku?: string): boolean {
  const normalizedProduct = normalizeProductValue(product);
  const normalizedSku = normalizeProductValue(sku);

  return normalizedProduct === 'code_quality'
    || normalizedSku === 'code_quality_ai_credit';
}

export function classifyProductCategory(
  model: string,
  product?: string,
  sku?: string
): ProductCategory {
  if (isImageGenerationUsage(model, sku)) {
    return IMAGE_GENERATION;
  }

  if (isSparkProduct(product, sku)) {
    return 'Spark';
  }

  if (isCodeQualityProduct(product, sku)) {
    return 'Code Quality';
  }

  if (isCodingAgentModel(model, sku)) {
    return 'Coding Agent';
  }

  if (isCodeReviewModel(model)) {
    return 'Code Review';
  }

  return 'Copilot';
}

export function getProductDisplayLabel(category: ProductCategory): string {
  return category === 'Coding Agent' ? 'Cloud Agent' : category;
}
