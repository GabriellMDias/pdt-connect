export type ClasseCurvaAbc = "A" | "B" | "C";

export type ResultadoCurvaAbc<T> = {
  linha: T;
  classe: ClasseCurvaAbc;
  percentual: number;
  percentualAcumulado: number;
};

export function classificarRazaoAbc(razaoAcumulada: number): ClasseCurvaAbc {
  if (razaoAcumulada <= 0.5) {
    return "A";
  }

  if (razaoAcumulada <= 0.75) {
    return "B";
  }

  return "C";
}

export function classificarCurvaAbc<T>(
  linhas: T[],
  obterValor: (linha: T) => number,
): ResultadoCurvaAbc<T>[] {
  const totalGrupo = linhas.reduce(
    (total, linha) => total + obterValorNumerico(obterValor(linha)),
    0,
  );

  const linhasOrdenadas = [...linhas].sort(
    (linhaAtual, proximaLinha) =>
      obterValorNumerico(obterValor(proximaLinha)) -
      obterValorNumerico(obterValor(linhaAtual)),
  );

  const resultados = new Map<T, ResultadoCurvaAbc<T>>();
  let indiceAtual = 0;
  let acumuladoGrupo = 0;

  while (indiceAtual < linhasOrdenadas.length) {
    const valorAtual = obterValorNumerico(
      obterValor(linhasOrdenadas[indiceAtual]),
    );
    let indiceFinalFaixa = indiceAtual;
    let somaFaixa = 0;

    while (
      indiceFinalFaixa < linhasOrdenadas.length &&
      obterValorNumerico(obterValor(linhasOrdenadas[indiceFinalFaixa])) ===
        valorAtual
    ) {
      somaFaixa += obterValorNumerico(
        obterValor(linhasOrdenadas[indiceFinalFaixa]),
      );
      indiceFinalFaixa += 1;
    }

    acumuladoGrupo += somaFaixa;
    const razaoAcumulada =
      totalGrupo === 0 ? Number.NaN : acumuladoGrupo / totalGrupo;
    const classe = classificarRazaoAbc(razaoAcumulada);
    const percentual = totalGrupo === 0 ? 0 : (valorAtual / totalGrupo) * 100;
    const percentualAcumulado = totalGrupo === 0 ? 0 : razaoAcumulada * 100;

    for (
      let indiceFaixa = indiceAtual;
      indiceFaixa < indiceFinalFaixa;
      indiceFaixa += 1
    ) {
      const linha = linhasOrdenadas[indiceFaixa];
      resultados.set(linha, {
        linha,
        classe,
        percentual,
        percentualAcumulado,
      });
    }

    indiceAtual = indiceFinalFaixa;
  }

  return linhas.map(
    (linha) =>
      resultados.get(linha) ?? {
        linha,
        classe: "C",
        percentual: 0,
        percentualAcumulado: 0,
      },
  );
}

function obterValorNumerico(value: number) {
  return Number.isFinite(value) ? value : 0;
}
