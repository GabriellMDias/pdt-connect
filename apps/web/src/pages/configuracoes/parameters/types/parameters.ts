/* eslint-disable @typescript-eslint/no-explicit-any */
export type ParameterScope = 'GLOBAL' | 'STORE' | 'BOTH';
export type ParameterType = 'STRING' | 'INT' | 'BOOL' | 'DECIMAL' | 'JSON';
export type ParameterSource = 'GLOBAL' | 'STORE';

export interface InvalidParameterValue {
  code: string;
  source: ParameterSource;
  value: null;
  valueError: 'parameter_invalid_json' | 'parameter_invalid_integer';
}

export interface ParameterListItem {
  code: string;
  description: string;
  group: string | null;
  groupName?: string | null;
  scope: ParameterScope;
  type: ParameterType;
  value: any; // AnyJson
  source?: ParameterSource | null;
  valueError?: InvalidParameterValue['valueError'];
}

export interface ParameterEffective {
  code: string;
  type: ParameterType;
  scope: ParameterScope;
  value: any; // AnyJson
  source: ParameterSource;
}

export type PatchGlobalBody = { value: any };
export type PatchStoreBody = { value: any; storeId: number };
