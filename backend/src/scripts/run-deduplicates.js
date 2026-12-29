/**
 * Script reutilizable: vincula (SeriesRelation) series YA EXISTENTES que
 * comparten nombre entre proveedores distintos.
 *
 * Los scrapers solo vinculan la serie recién creada; este script compara
 * las series existentes entre sí, así que sirve para repararlas o para
 * ejecutarlo de vez en cuando.
 *
 * Criterio de match (el mismo de resolveCanonicalSeries):
 *   - normalizeSeriesName(nombre) igual, o
 *   - normalizeSeriesName(alias de SeriesAlias) igual al nombre de otra serie.
 *
 * Seguridad:
 *   - Por defecto es DRY-RUN: solo lista lo que haría. Usa --apply para escribir.
 *   - Idempotente: las series ya vinculadas (en cualquier punto del cluster)
 *     se ignoran, así que se puede ejecutar varias veces.
 *   - Si dos series del MISMO proveedor comparten nombre, o los tipos
 *     (manga/manhwa/manhua) no coinciden, no vincula y lo reporta para
 *     revisión manual (--ignore-type desactiva solo la comprobación de tipo).
 *   - Nunca fusiona ni borra series: solo crea SeriesRelation.
 *
 * Uso (desde backend/):
 *   pnpm exec node src/scripts/run-deduplicates.js
 *   pnpm exec node src/scripts/run-deduplicates.js --apply
 *   pnpm exec node src/scripts/run-deduplicates.js --apply --ignore-type
 */
import { pathToFileURL } from "node:url";

class UnionFind {
    constructor() {
        this.parent = new Map();
    }

    add(x) {
        if (!this.parent.has(x)) this.parent.set(x, x);
    }

    find(x) {
        let root = x;
        while (this.parent.get(root) !== root) root = this.parent.get(root);
        let cur = x;
        while (cur !== root) {
            const next = this.parent.get(cur);
            this.parent.set(cur, root);
            cur = next;
        }
        return root;
    }

    union(a, b) {
        const ra = this.find(a);
        const rb = this.find(b);
        if (ra !== rb) this.parent.set(rb, ra);
    }
}

function seriesPriority(s) {
    return s.providers.length
        ? Math.min(...s.providers.map((p) => p.priority))
        : 99;
}

/**
 * Función pura (sin BD) que calcula qué vincular.
 *
 * @param {object}   input
 * @param {Array<{id:number,name:string,type:string|null,aliases:string[],
 *                providers:Array<{id:number,name:string,priority:number}>}>} input.series
 * @param {Array<{primarySeriesId:number,fallbackSeriesId:number}>} input.relations
 * @param {(name:string)=>string} input.normalize
 * @param {boolean} [input.ignoreType]
 * @returns {{links: Array, conflicts: Array}}
 *   links: [{ primary, fallback, key, via }]  (primary/fallback son series "raíz" de cada cluster)
 *   conflicts: [{ key, reason, members }]
 */
export function planSeriesLinks({ series, relations, normalize, ignoreType = false }) {
    const byId = new Map(series.map((s) => [s.id, s]));

    // 1) Clusters actuales (componentes conexos de SeriesRelation).
    const uf = new UnionFind();
    for (const s of series) uf.add(s.id);
    const fallbackIds = new Set();
    for (const r of relations) {
        if (!byId.has(r.primarySeriesId) || !byId.has(r.fallbackSeriesId)) continue;
        uf.union(r.primarySeriesId, r.fallbackSeriesId);
        fallbackIds.add(r.fallbackSeriesId);
    }

    const comps = new Map();
    for (const s of series) {
        const root = uf.find(s.id);
        let c = comps.get(root);
        if (!c) {
            c = { members: [], providers: new Map(), types: new Set() };
            comps.set(root, c);
        }
        c.members.push(s);
        for (const p of s.providers) c.providers.set(p.id, p);
        if (s.type) c.types.add(s.type.toLowerCase());
    }

    // Estado de trabajo: clusters que se van fusionando a medida que se planifican links.
    const wuf = new UnionFind();
    const work = new Map();
    for (const [root, c] of comps) {
        wuf.add(root);
        // La "raíz" del cluster es la serie que nunca es fallback de otra.
        const roots = c.members.filter((m) => !fallbackIds.has(m.id));
        const pool = (roots.length ? roots : c.members)
            .slice()
            .sort((a, b) => seriesPriority(a) - seriesPriority(b) || a.id - b.id);
        work.set(root, {
            providers: new Map(c.providers),
            types: new Set(c.types),
            rep: pool[0],
        });
    }

    // 2) Índice clave normalizada -> series que la tienen (por nombre o alias).
    const index = new Map();
    const addKey = (text, id, via) => {
        const key = normalize(text);
        if (!key) return; // títulos sin caracteres latinos quedan vacíos: no comparables
        let hits = index.get(key);
        if (!hits) index.set(key, (hits = new Map()));
        if (hits.get(id) !== "nombre") hits.set(id, via);
    };
    for (const s of series) {
        addKey(s.name, s.id, "nombre");
        for (const alias of s.aliases) addKey(alias, s.id, "alias");
    }

    // 3) Planificar.
    const links = [];
    const conflicts = [];
    const describe = (s) => ({
        id: s.id,
        name: s.name,
        providers: s.providers.map((p) => p.name),
    });

    for (const [key, hits] of [...index].sort(([a], [b]) => a.localeCompare(b))) {
        const workRoots = [...new Set([...hits.keys()].map((id) => wuf.find(uf.find(id))))];
        if (workRoots.length < 2) continue; // ya están en el mismo cluster

        let group = workRoots.map((root) => ({ root, meta: work.get(root) }));

        const providerTotal = group.reduce((n, g) => n + g.meta.providers.size, 0);
        const providerUnique = new Set(group.flatMap((g) => [...g.meta.providers.keys()]));
        let reason = null;
        if (providerUnique.size !== providerTotal) {
            reason = "mismo proveedor en más de un grupo";
        } else if (!ignoreType) {
            const types = new Set(group.flatMap((g) => [...g.meta.types]));
            if (types.size > 1) reason = `tipos distintos (${[...types].join(", ")})`;
        }

        if (reason) {
            conflicts.push({
                key,
                reason,
                members: [...hits.keys()].map((id) => describe(byId.get(id))),
            });
            continue;
        }

        group.sort(
            (a, b) =>
                seriesPriority(a.meta.rep) - seriesPriority(b.meta.rep) ||
                a.meta.rep.id - b.meta.rep.id,
        );
        let target = group[0];
        for (const other of group.slice(1)) {
            const viaNombre = [...hits].some(
                ([id, via]) => via === "nombre" && wuf.find(uf.find(id)) === other.root,
            );
            links.push({
                primary: describe(target.meta.rep),
                fallback: describe(other.meta.rep),
                key,
                via: viaNombre ? "nombre" : "alias",
            });

            wuf.union(target.root, other.root);
            const newRoot = wuf.find(target.root);
            const merged = {
                providers: new Map([...target.meta.providers, ...other.meta.providers]),
                types: new Set([...target.meta.types, ...other.meta.types]),
                rep: target.meta.rep,
            };
            work.delete(target.root);
            work.delete(other.root);
            work.set(newRoot, merged);
            target = { root: newRoot, meta: merged };
        }
    }

    return { links, conflicts };
}

async function applyLink(link, deps) {
    const { prisma, createSeriesRelation, updateSeriesMetadata, normalizeCoverUrl } = deps;

    // createSeriesRelation decide primary/fallback por prioridad de provider.
    await createSeriesRelation(link.primary.id, link.fallback.id);

    const rel = await prisma.seriesRelation.findFirst({
        where: {
            OR: [
                { primarySeriesId: link.primary.id, fallbackSeriesId: link.fallback.id },
                { primarySeriesId: link.fallback.id, fallbackSeriesId: link.primary.id },
            ],
        },
    });
    if (!rel) throw new Error("La relación no quedó creada");

    // Igual que AdminSeriesService.createRelation: si el primary no tiene cover, copiar el del fallback.
    const primary = await prisma.series.findUnique({
        where: { id: rel.primarySeriesId },
        select: { cover: true },
    });
    if (!primary?.cover) {
        const fallback = await prisma.series.findUnique({
            where: { id: rel.fallbackSeriesId },
            select: { cover: true },
        });
        const cover = normalizeCoverUrl(fallback?.cover);
        if (cover) {
            await prisma.series.update({
                where: { id: rel.primarySeriesId },
                data: { cover },
            });
        }
    }

    await updateSeriesMetadata(rel.primarySeriesId);
}

const fmt = (s) => `"${s.name}" (#${s.id}, ${s.providers.join("+") || "sin proveedor"})`;

async function main() {
    const apply = process.argv.includes("--apply");
    const ignoreType = process.argv.includes("--ignore-type");

    // Imports dinámicos para que planSeriesLinks sea testeable sin Prisma/BD.
    const [
        { prisma },
        { default: logger },
        { normalizeSeriesName, createSeriesRelation },
        { updateSeriesMetadata },
        { normalizeCoverUrl },
    ] = await Promise.all([
        import("../config/prisma.js"),
        import("../config/logger.js"),
        import("../manga/scrapers/seriesMatcher.js"),
        import("../manga/scrapers/updateSeriesMetadata.js"),
        import("../manga/coverUrl.js"),
    ]);

    try {
        logger.info({ apply, ignoreType }, "Buscando series existentes con el mismo nombre...");

        const [rows, relations] = await Promise.all([
            prisma.series.findMany({
                select: {
                    id: true,
                    name: true,
                    type: true,
                    aliases: { select: { alias: true } },
                    providerSeries: {
                        select: {
                            provider: { select: { id: true, name: true, priority: true } },
                        },
                    },
                },
            }),
            prisma.seriesRelation.findMany({
                select: { primarySeriesId: true, fallbackSeriesId: true },
            }),
        ]);

        const series = [];
        let withoutProvider = 0;
        for (const r of rows) {
            const providers = [
                ...new Map(r.providerSeries.map((ps) => [ps.provider.id, ps.provider])).values(),
            ];
            if (!providers.length) {
                withoutProvider++;
                continue;
            }
            series.push({
                id: r.id,
                name: r.name,
                type: r.type,
                aliases: r.aliases.map((a) => a.alias),
                providers,
            });
        }

        const { links, conflicts } = planSeriesLinks({
            series,
            relations,
            normalize: normalizeSeriesName,
            ignoreType,
        });

        for (const l of links) {
            logger.info(`[vincular:${l.via}] ${fmt(l.primary)}  <-  ${fmt(l.fallback)}  | clave: "${l.key}"`);
        }
        for (const c of conflicts) {
            logger.warn(
                `[revisar] ${c.reason} | clave: "${c.key}" | ${c.members.map(fmt).join("  ~  ")}`,
            );
        }

        logger.info(
            {
                series: series.length,
                sinProveedor: withoutProvider,
                vinculosPlanificados: links.length,
                conflictos: conflicts.length,
            },
            "Análisis completado",
        );

        if (!apply) {
            logger.info("Dry-run: no se creó nada. Ejecuta con --apply para crear los vínculos.");
            return 0;
        }

        let created = 0;
        let failed = 0;
        const deps = { prisma, createSeriesRelation, updateSeriesMetadata, normalizeCoverUrl };
        for (const link of links) {
            try {
                await applyLink(link, deps);
                created++;
            } catch (err) {
                failed++;
                logger.error(
                    { err, primaryId: link.primary.id, fallbackId: link.fallback.id },
                    "Error vinculando series",
                );
            }
        }

        logger.info({ created, failed }, "Vinculación completada");
        return failed ? 1 : 0;
    } finally {
        await prisma.$disconnect();
    }
}

const isDirectRun =
    process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectRun) {
    main()
        .then((code) => process.exit(code))
        .catch((err) => {
            console.error("Error ejecutando vinculación de series:", err);
            process.exit(1);
        });
}