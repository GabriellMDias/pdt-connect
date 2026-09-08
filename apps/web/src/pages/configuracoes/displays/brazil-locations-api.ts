import type { BrazilCity, BrazilState } from "./types";

const IBGE_LOCATIONS_BASE =
  "https://servicodados.ibge.gov.br/api/v1/localidades";
const REQUEST_TIMEOUT_MS = 12_000;

type IbgeState = { id?: unknown; sigla?: unknown; nome?: unknown };
type IbgeCity = { id?: unknown; nome?: unknown };

let statesRequest: Promise<BrazilState[]> | null = null;
const cityRequests = new Map<string, Promise<BrazilCity[]>>();

async function requestJson(path: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = window.setTimeout(
    () => controller.abort(),
    REQUEST_TIMEOUT_MS,
  );
  try {
    const response = await fetch(`${IBGE_LOCATIONS_BASE}${path}`, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      throw new Error(`O IBGE respondeu com status ${response.status}.`);
    }
    return response.json();
  } catch (cause) {
    if (cause instanceof Error && cause.name === "AbortError") {
      throw new Error(
        "A consulta de localidades ao IBGE demorou para responder.",
      );
    }
    throw cause instanceof Error
      ? cause
      : new Error("Não foi possível consultar as localidades no IBGE.");
  } finally {
    window.clearTimeout(timeout);
  }
}

function compareNames(left: { name: string }, right: { name: string }) {
  return left.name.localeCompare(right.name, "pt-BR");
}

export function listBrazilStates(): Promise<BrazilState[]> {
  if (statesRequest) return statesRequest;

  statesRequest = requestJson("/estados?orderBy=nome")
    .then((payload) => {
      if (!Array.isArray(payload))
        throw new Error("Resposta inválida do IBGE.");
      const states = (payload as IbgeState[])
        .filter(
          (item) =>
            typeof item.id === "number" &&
            typeof item.sigla === "string" &&
            /^[A-Z]{2}$/.test(item.sigla) &&
            typeof item.nome === "string",
        )
        .map((item) => ({
          id: item.id as number,
          code: item.sigla as string,
          name: item.nome as string,
        }))
        .sort(compareNames);
      if (states.length !== 27) {
        throw new Error(
          "A lista de estados retornada pelo IBGE está incompleta.",
        );
      }
      return states;
    })
    .catch((cause) => {
      statesRequest = null;
      throw cause;
    });

  return statesRequest;
}

export function listBrazilCities(stateCode: string): Promise<BrazilCity[]> {
  const normalizedState = stateCode.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(normalizedState)) {
    return Promise.reject(new Error("Selecione um estado válido."));
  }

  const cached = cityRequests.get(normalizedState);
  if (cached) return cached;

  const request = requestJson(
    `/estados/${encodeURIComponent(normalizedState)}/municipios?orderBy=nome`,
  )
    .then((payload) => {
      if (!Array.isArray(payload))
        throw new Error("Resposta inválida do IBGE.");
      const cities = (payload as IbgeCity[])
        .filter(
          (item) =>
            typeof item.id === "number" && typeof item.nome === "string",
        )
        .map((item) => ({
          id: item.id as number,
          name: item.nome as string,
        }))
        .sort(compareNames);
      if (cities.length === 0) {
        throw new Error("Nenhum município foi retornado para o estado.");
      }
      return cities;
    })
    .catch((cause) => {
      cityRequests.delete(normalizedState);
      throw cause;
    });

  cityRequests.set(normalizedState, request);
  return request;
}
