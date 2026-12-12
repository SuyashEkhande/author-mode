"""Create a reflowable, text-only EPUB 3 from approved chapter text."""
import io
import re
import uuid
import zipfile
from datetime import datetime, timezone
from html import escape
from xml.etree import ElementTree


def paragraph_markup(text, line_break):
    return "\n".join("<p>" + escape(para).replace("\n", line_break) + "</p>"
                     for para in re.split(r"\n\s*\n", text.strip()))


def epub_bytes(data, language):
    if not re.fullmatch(r"[A-Za-z]{2,8}(-[A-Za-z0-9]{1,8})*", language):
        raise ValueError("Specify the book's language tag, such as en-IN")
    title, author = escape(data["title"]), escape(data["author"])
    identifiers = []
    toc = []
    files = {}

    def page(heading, content):
        return (f'<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" '
                f'xml:lang="{language}" lang="{language}"><head><title>{heading}</title></head>'
                f'<body>{content}</body></html>')

    files["title.xhtml"] = page(title, f"<h1>{title}</h1><p>{author}</p>")
    for i, chapter in enumerate(data["chapters"], start=1):
        ident = f"chapter-{i}"
        identifiers.append(ident)
        name = escape(chapter["title"])
        scenes = [paragraph_markup(scene["text"], "<br/>") for scene in chapter["scenes"]]
        files[ident + ".xhtml"] = page(name, "<h1>" + name + "</h1>" + "\n<hr/>\n".join(scenes))
        toc.append(f'<li><a href="{ident}.xhtml">{name}</a></li>')
    files["toc.xhtml"] = page(title, '<nav epub:type="toc"><h1>Contents</h1><ol>' + "".join(toc) + "</ol></nav>")
    manifest = ['<item id="toc" href="toc.xhtml" media-type="application/xhtml+xml" properties="nav"/>']
    spine = []
    for ident in ["title", *identifiers]:
        manifest.append(f'<item id="{ident}" href="{ident}.xhtml" media-type="application/xhtml+xml"/>')
        spine.append(f'<itemref idref="{ident}"/>')
    modified = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    files["package.opf"] = (
        '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">'
        '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">'
        f'<dc:identifier id="uid">urn:uuid:{uuid.uuid4()}</dc:identifier>'
        f'<dc:title>{title}</dc:title><dc:creator>{author}</dc:creator>'
        f'<dc:language>{language}</dc:language><meta property="dcterms:modified">{modified}</meta>'
        '</metadata><manifest>' + "".join(manifest) + '</manifest><spine>' + "".join(spine) +
        '</spine></package>')
    output = io.BytesIO()
    with zipfile.ZipFile(output, "w", compression=zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
        archive.writestr("META-INF/container.xml", '<container version="1.0" '
                         'xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles>'
                         '<rootfile full-path="EPUB/package.opf" media-type="application/oebps-package+xml"/>'
                         '</rootfiles></container>')
        for filename, content in files.items():
            ElementTree.fromstring(content)
            archive.writestr("EPUB/" + filename, content)
    return output.getvalue()
