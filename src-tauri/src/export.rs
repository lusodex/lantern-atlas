use std::{io::BufWriter, path::Path};
use tauri::ipc::{InvokeBody, Request};
use tempfile::NamedTempFile;

const WIDTH: u32 = 1800;
const MAX_HEIGHT: u32 = 16000;

fn dimensions(pixels: &[u8]) -> Result<(u32, u32), String> {
    let stride = WIDTH as usize * 4;
    if pixels.is_empty()
        || !pixels.len().is_multiple_of(stride)
        || pixels.len() / stride > MAX_HEIGHT as usize
    {
        return Err("Invalid handout dimensions.".into());
    }
    Ok((WIDTH, (pixels.len() / stride) as u32))
}

// No file, DOM, serialized editor state or text chunks cross the encoder boundary.
fn write_png(path: &Path, pixels: &[u8]) -> Result<(), Box<dyn std::error::Error>> {
    let (width, height) = dimensions(pixels)?;
    let parent = path.parent().ok_or("Missing destination folder")?;
    let mut file = NamedTempFile::new_in(parent)?;
    {
        let mut encoder = png::Encoder::new(BufWriter::new(file.as_file_mut()), width, height);
        encoder.set_color(png::ColorType::Rgba);
        encoder.set_depth(png::BitDepth::Eight);
        encoder.set_compression(png::Compression::Fast);
        let mut writer = encoder.write_header()?;
        writer.write_image_data(pixels)?;
        writer.finish()?;
    }
    file.as_file().sync_all()?;
    file.persist(path)?;
    Ok(())
}

#[tauri::command]
pub async fn export_png(
    window: tauri::WebviewWindow,
    request: Request<'_>,
) -> Result<Option<String>, String> {
    let InvokeBody::Raw(body) = request.body() else {
        return Err("Expected a raster handout.".into());
    };
    dimensions(body)?;
    let pixels = body.clone();
    tauri::async_runtime::spawn_blocking(move || {
        let Some(mut path) = rfd::FileDialog::new()
            .set_parent(&window)
            .set_title("Export player handout")
            .add_filter("PNG image", &["png"])
            .set_file_name("Bellwater.png")
            .save_file()
        else {
            return Ok(None);
        };
        if path.extension().is_none() {
            path.set_extension("png");
            if path.exists() {
                return Err("That PNG already exists. Select the file to replace it.".into());
            }
        }
        if !path
            .extension()
            .is_some_and(|ext| ext.eq_ignore_ascii_case("png"))
        {
            return Err("Please choose a .png file.".into());
        }
        write_png(&path, &pixels).map_err(|err| err.to_string())?;
        Ok(Some(
            path.file_name()
                .unwrap_or_default()
                .to_string_lossy()
                .into_owned(),
        ))
    })
    .await
    .map_err(|err| err.to_string())?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_only_pixels_to_a_new_file_and_preserves_it_on_error() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("Bellwater.png");
        let pixels = vec![120; WIDTH as usize * 4 * 3];
        write_png(&path, &pixels).unwrap();
        assert!(write_png(&path, &[1, 2, 3]).is_err());
        let bytes = std::fs::read(&path).unwrap();
        let mut reader = png::Decoder::new(std::io::Cursor::new(&bytes))
            .read_info()
            .unwrap();
        let mut decoded = vec![0; pixels.len()];
        reader.next_frame(&mut decoded).unwrap();
        assert_eq!(pixels, decoded);
        let mut chunks = &bytes[8..];
        while !chunks.is_empty() {
            let size = u32::from_be_bytes(chunks[..4].try_into().unwrap()) as usize;
            assert!(matches!(&chunks[4..8], b"IHDR" | b"IDAT" | b"IEND"));
            chunks = &chunks[12 + size..];
        }
    }
}
