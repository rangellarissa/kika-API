const { createClient } = require("@supabase/supabase-js");

const supabaseUrl = 'https://eyhkeplvlebxzwydslpe.supabase.co'
const supabaseKey = process.env.SUPABASE_KEY || "";
const supabase = createClient(supabaseUrl, supabaseKey);
const tableWithImages = ['obra', 'exposicao', 'novidade', 'research']

// research already has a column called imagem (the image id), so list its columns and
// let imagem be only the joined image; selecting "*" too would return the key twice.
const researchSelect = `
      id, created_at, data, titulo, autora, texto,
      imagem ( id, imageURL )
    `;

function buildSelect(table) {
  if (table === "research") {
    return researchSelect;
  }

  if (tableWithImages.includes(table)) {
    return `
      *,
      imagem ( imageURL )
    `;
  }

  return "*";
}

// These tables store an array of imagem ids in "imagens".
const tablesWithImageList = ['residencia', 'project'];

// imagens is an array of imagem ids; reads return the rows themselves, in the
// same order. Writes still take ids.
async function withImages(rows) {
  const ids = rows.flatMap((row) => row.imagens || []);
  let images = [];
  if (ids.length) {
    const { data, error } = await supabase.from("imagem").select("id, imageURL, legenda").in("id", ids);
    if (error) throw error;
    images = data;
  }
  const byId = new Map(images.map((image) => [image.id, image]));
  return rows.map((row) => ({
    ...row,
    imagens: (row.imagens || []).map((id) => byId.get(id)).filter(Boolean),
  }));
}

async function findAll(table) {
  if (tableWithImages.includes(table)) {

    if (table === "exposicao") {
      const { data, error } = await supabase
        .from("exposicao")
        .select(`
          *,
          exposicao_imagens (
            ordem,
            imagem (
              imageURL
            )
          )
        `);

      if (error) {
        throw error;
      }

      return data.map((item) => ({
        ...item,
        images: item.exposicao_imagens
          ?.sort((a, b) => a.ordem - b.ordem)
          .map((img) => img.imagem.imageURL) || []
      }));
    }
    const { data, error } = await supabase.from(table).select(buildSelect(table));
    if (error) {
      throw error;
    }
    return data;
  };
  const { data, error } = await supabase.from(table).select("*");
  if (error) {
    throw error;
  }
  return tablesWithImageList.includes(table) ? withImages(data) : data;
}

async function findOne(table, id) {
  const { data, error } = await supabase
    .from(table)
    .select(buildSelect(table))
    .eq("id", id);

  if (error) throw error;

  if (tablesWithImageList.includes(table) && data?.length) return (await withImages(data))[0];

  return data ? data[0] : null;
}

async function findBySlug(table, slug) {

  if (table === "exposicao") {

    const { data, error } = await supabase
      .from("exposicao")
      .select(`
        id,
        titulo,
        slug,
        texto,
        ano,
        local,
        exposicao_imagens (
          ordem,
          imagem (
            imageURL
          )
        )
      `)
      .eq("slug", slug)
      .maybeSingle();

    if (error) {
      throw error;
    }

    if (!data) return null;

    return {
      ...data,
      images: data.exposicao_imagens
        .sort((a, b) => a.ordem - b.ordem)
        .map(item => item.imagem.imageURL)
    };
  }

  const { data, error } = await supabase
    .from(table)
    .select(buildSelect(table))
    .eq("slug", slug)
    .maybeSingle();

  if (error) throw error;

  if (table === "residencia" && data) return (await withImages([data]))[0];

  return data
}

async function create(table, body) {
  const { data, error } = await supabase
    .from(table)
    .insert(body)
    .select();
  if (error) {
    throw error;
  }
  return data;
}

async function update(table, id, body = {}) {
  const { data, error } = await supabase
    .from(table)
    .update(body)
    .eq("id", id)
    .select();
  if (error) {
    throw error;
  }
  return data;
}

async function remove(table, id) {
  const { data, error } = await supabase.from(table).delete().eq("id", id).select();
  if (error) {
    throw error;
  }
  return data;
}

module.exports = {
  supabase,
  findAll,
  findOne,
  findBySlug,
  create,
  update,
  remove,
};
