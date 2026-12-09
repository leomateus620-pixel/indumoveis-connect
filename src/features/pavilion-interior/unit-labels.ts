/** Os arquivos documentais nomeiam as unidades como "Lote N"; exibimos o rótulo configurado. */
export function relabelUnitName(name: string, singular: string) {
  return singular === "Lote" ? name : name.replace(/^Lote\b/, singular);
}
export function relabelPlanUnits<P extends { environments: readonly { name: string }[] }>(
  plan: P,
  singular: string,
): P {
  if (singular === "Lote") return plan;
  return {
    ...plan,
    environments: plan.environments.map((e) => ({ ...e, name: relabelUnitName(e.name, singular) })),
  };
}
