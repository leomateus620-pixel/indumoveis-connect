import { describe, expect, it } from "vitest";
import {
  directoryIndex,
  combinePeople,
  splitAssignees,
  normalizeSearch,
  presentAssignments,
  orgKey,
  type Directory,
} from "./ecosystem";
import { validateAgendaSearch } from "./agenda-search";

const directory: Directory = {
  editionId: "ed",
  peopleCount: 2,
  areaCount: 2,
  people: [
    { id: "a", name: "Luísa Costa", portrait: null },
    { id: "b", name: "Luísa Costa", portrait: null },
  ],
  areas: [
    { id: "1", name: "Feira", is_coordinating: true },
    { id: "2", name: "Organização", is_coordinating: false },
  ],
  links: [
    { personId: "a", commissionId: "1", title: "Integra", kind: "commission" },
    { personId: "a", commissionId: "1", title: "Tesoureira", kind: "office" },
    { personId: "a", commissionId: "2", title: "Integra", kind: "commission" },
    { personId: "b", commissionId: null, title: "Presidente", kind: "entity" },
    { personId: "b", commissionId: "outro", title: "Indevido", kind: "commission" },
  ],
};
describe("Diretório da edição", () => {
  it("mantém homônimos, múltiplos cargos e entidades independentes", () => {
    const { members, labels, people } = directoryIndex(directory);
    expect(people.size).toBe(2);
    expect(members("1")).toEqual([directory.people[0]]);
    expect(members("2")).toEqual(members("1"));
    expect(labels("a")).toHaveLength(3);
    expect(labels("b")).toEqual(["Presidente"]);
    expect(normalizeSearch("  ORGANIZAÇÃO ")).toBe("organizacao");
  });
  it("mostra uma identidade confirmada uma vez por ID e mantém perfis legados", () => {
    const menu = combinePeople(
      [
        { id: "u", full_name: "Original" },
        { id: "v", full_name: "Legado" },
      ],
      [
        { id: "u", full_name: "Pessoa", personId: "a" },
        { id: orgKey("b"), full_name: "Pessoa", personId: "b" },
      ],
    );
    expect(menu).toHaveLength(3);
    expect(menu.filter((p) => p.id === "u")).toEqual([
      { id: "u", full_name: "Pessoa", personId: "a" },
    ]);
  });
  it("envia os dois tipos ao banco sem repetir o principal", () => {
    expect(splitAssignees("person_p", ["person_p", "v", "v", "person_a", ""])).toEqual({
      p_primary_person: "p",
      p_person_ids: ["a"],
      p_assignee_ids: ["v"],
      p_primary_assignee: null,
    });
    expect(splitAssignees("v", ["person_a", "v"])).toMatchObject({
      p_primary_assignee: "v",
      p_primary_person: null,
      p_person_ids: ["a"],
      p_assignee_ids: [],
    });
    expect(splitAssignees("", []).p_primary_assignee).toBeNull();
    expect(validateAgendaSearch({ assignee: "person_a" }).assignee).toBe("person_a");
  });
  it("reabre o vínculo institucional após associação ao perfil sem reescrever o histórico", () => {
    const raw = {
      assignee_id: null,
      activity_people: [{ person_id: "p", is_primary: true }],
      activity_assignees: [{ profile_id: "u", is_primary: false }],
    };
    const view = presentAssignments(
      raw,
      new Map([["p", { id: "perfil", full_name: "Pessoa", personId: "p" }]]),
    );
    expect(view.assignee_id).toBe("person_p");
    expect(view.activity_assignees).toHaveLength(2);
    expect(view.activity_assignees[1]).toMatchObject({
      linkedProfile: "perfil",
      profile_id: "person_p",
    });
    expect(raw.assignee_id).toBeNull();
    expect(raw.activity_assignees).toHaveLength(1);
  });
});
