export interface TrendParamMeta {
  code: string;
  name: string;
  unit: string;
  standardPerDay: number | null;
  averagePerDay: number | null;
  minimumPerDay: number | null;
  maximumPerDay: number | null;
  limitExceedEvents: number;
}
