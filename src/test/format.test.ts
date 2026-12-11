import { localToIso, maskCep, maskPhone, nextDays, pointsFor, precoAtual, validateCadastro, type CadastroForm } from "../lib/format";

const base: CadastroForm = {
  nome: "Ana Souza", telefone: "(11) 98765-4321", email: "ana@x.com", cep: "01310-100", logradouro: "Av. Paulista", numero: "1000",
  complemento: "", bairro: "Bela Vista", cidade: "São Paulo", uf: "SP", aceita_email: true, aceita_promocoes: false,
  periodo_preferido: "", profissional_preferido: "", observacoes: "", aceite_termos: true,
};

describe("cadastro do cliente", () => {
  it("aceita um cadastro completo", () => expect(validateCadastro(base, true)).toEqual({}));
  it("exige nome e sobrenome, celular com DDD, CEP e aceite dos termos", () => {
    const e = validateCadastro({ ...base, nome: "Ana", telefone: "1133334444", cep: "123", aceite_termos: false }, true);
    expect(Object.keys(e).sort()).toEqual(["aceite_termos", "cep", "nome", "telefone"]);
  });
  it("na edição não pede o aceite de novo", () => expect(validateCadastro({ ...base, aceite_termos: false }, false)).toEqual({}));
  it("máscaras", () => {
    expect(maskPhone("11987654321")).toBe("(11) 98765-4321");
    expect(maskCep("01310100")).toBe("01310-100");
  });
});

describe("datas no fuso de São Paulo", () => {
  it("converte horário local para UTC", () => expect(localToIso("2026-12-14", "10:00")).toBe("2026-12-14T13:00:00.000Z"));
  it("lista os próximos dias sem repetir", () => {
    const d = nextDays(3, new Date("2026-12-11T15:00:00Z"));
    expect(d).toEqual(["2026-12-11", "2026-12-12", "2026-12-13"]);
  });
});

describe("loja e pontos", () => {
  it("usa o preço promocional só em promoção", () => {
    expect(precoAtual({ preco: 80, preco_promocional: 60, situacao: "promocao" })).toBe(60);
    expect(precoAtual({ preco: 80, preco_promocional: 60, situacao: "disponivel" })).toBe(80);
  });
  it("calcula pontos como o servidor", () => {
    expect(pointsFor(159.8, 1, 0)).toBe(159);
    expect(pointsFor(100, 1, 5)).toBe(105);
    expect(pointsFor(0, 1, 5)).toBe(0);
  });
});
