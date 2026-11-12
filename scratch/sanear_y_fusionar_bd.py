import zipfile
import xml.etree.ElementTree as ET
import xml.sax.saxutils
import re
import os

# ==============================================================================
# 1. MOTOR DE LECTURA Y ESCRITURA XLSX (PURO PYTHON, CERO DEPENDENCIAS)
# ==============================================================================

def get_shared_strings(z):
    try:
        sst_xml = z.read('xl/sharedStrings.xml')
        tree = ET.fromstring(sst_xml)
        strings = []
        for si in tree.findall('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}si'):
            text = "".join([t.text or "" for t in si.findall('.//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t')])
            strings.append(text)
        return strings
    except KeyError:
        return []

def read_sheet(filename, sheet_name):
    with zipfile.ZipFile(filename) as z:
        ss = get_shared_strings(z)
        wb_tree = ET.fromstring(z.read('xl/workbook.xml'))
        sheets = wb_tree.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}sheets')
        rels_tree = ET.fromstring(z.read('xl/_rels/workbook.xml.rels'))
        rId_map = {rel.attrib['Id']: rel.attrib['Target'] for rel in rels_tree}
        target = None
        for s in sheets:
            if s.attrib['name'] == sheet_name:
                rId = s.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']
                target = rId_map[rId]
                if not target.startswith('xl/'): target = 'xl/' + target
                break
        if not target:
            raise KeyError(f"Hoja '{sheet_name}' no encontrada en {filename}")
        sheet_xml = z.read(target)
        tree = ET.fromstring(sheet_xml)
        sheet_data = tree.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}sheetData')

        rows = []
        for row in sheet_data.findall('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}row'):
            row_dict = {}
            max_c = 0
            for c in row.findall('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}c'):
                ref = c.attrib.get('r', '')
                t = c.attrib.get('t')
                val = ''
                if t == 'inlineStr':
                    is_el = c.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}is')
                    if is_el is not None:
                        val = "".join([el.text or "" for el in is_el.findall('.//{http://schemas.openxmlformats.org/spreadsheetml/2006/main}t')])
                else:
                    v = c.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}v')
                    if v is not None and v.text:
                        if t == 's' and v.text.isdigit():
                            idx = int(v.text)
                            val = ss[idx] if idx < len(ss) else v.text
                        else: val = v.text
                letters = "".join([x for x in ref if x.isalpha()])
                idx = 0
                for char in letters: idx = idx * 26 + (ord(char.upper()) - ord('A') + 1)
                idx -= 1
                max_c = max(max_c, idx)
                row_dict[idx] = val.strip()
            rows.append([row_dict.get(i, '') for i in range(max_c + 1)])
        return rows

def list_sheet_names(filename):
    with zipfile.ZipFile(filename) as z:
        wb_tree = ET.fromstring(z.read('xl/workbook.xml'))
        sheets = wb_tree.find('{http://schemas.openxmlformats.org/spreadsheetml/2006/main}sheets')
        return [s.attrib['name'] for s in sheets]

def create_xlsx(filename, sheets_dict):
    z = zipfile.ZipFile(filename, 'w', compression=zipfile.ZIP_DEFLATED)
    
    # 1. [Content_Types].xml
    ct = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>']
    ct.append('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">')
    ct.append('<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>')
    ct.append('<Default Extension="xml" ContentType="application/xml"/>')
    ct.append('<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>')
    for i in range(1, len(sheets_dict) + 1):
        ct.append(f'<Override PartName="/xl/worksheets/sheet{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')
    ct.append('</Types>')
    z.writestr('[Content_Types].xml', ''.join(ct))
    
    # 2. _rels/.rels
    rels = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>']
    rels.append('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">')
    rels.append('<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>')
    rels.append('</Relationships>')
    z.writestr('_rels/.rels', ''.join(rels))
    
    # 3. xl/workbook.xml & xl/_rels/workbook.xml.rels
    wb = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>']
    wb.append('<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">')
    wb.append('<sheets>')
    
    wb_rels = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>']
    wb_rels.append('<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">')
    
    def idx2col(i):
        res = ''
        i += 1
        while i > 0:
            i, rem = divmod(i - 1, 26)
            res = chr(65 + rem) + res
        return res

    for idx, (name, rows) in enumerate(sheets_dict.items(), start=1):
        rId = f'rId{idx}'
        wb.append(f'<sheet name="{xml.sax.saxutils.escape(name)}" sheetId="{idx}" r:id="{rId}"/>')
        wb_rels.append(f'<Relationship Id="{rId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet{idx}.xml"/>')
        
        ws = ['<?xml version="1.0" encoding="UTF-8" standalone="yes"?>']
        ws.append('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">')
        ws.append('<sheetData>')
        for r_idx, row in enumerate(rows, start=1):
            if not any(x != '' for x in row): continue
            ws.append(f'<row r="{r_idx}">')
            for c_idx, cell in enumerate(row):
                if cell is None or cell == '': continue
                ref = f'{idx2col(c_idx)}{r_idx}'
                s_val = xml.sax.saxutils.escape(str(cell))
                ws.append(f'<c r="{ref}" t="inlineStr"><is><t>{s_val}</t></is></c>')
            ws.append('</row>')
        ws.append('</sheetData>')
        ws.append('</worksheet>')
        z.writestr(f'xl/worksheets/sheet{idx}.xml', ''.join(ws))
        
    wb.append('</sheets>')
    wb.append('</workbook>')
    z.writestr('xl/workbook.xml', ''.join(wb))
    
    wb_rels.append('</Relationships>')
    z.writestr('xl/_rels/workbook.xml.rels', ''.join(wb_rels))
    z.close()

# ==============================================================================
# 2. FUNCIONES DE NORMALIZACIÓN CLÍNICA
# ==============================================================================

ZONAS_OFICIALES = [
    'BARBOSA', 'SAN GIL', 'BUCARAMANGA', 'PIEDECUESTA', 'FLORIDABLANCA',
    'EL CARMEN DE CHUCURI', 'CIMITARRA', 'MALAGA', 'SABANA DE TORRES'
]

MUNICIPIO_A_ZONA = {
    'BARBOSA': 'BARBOSA', 'VELEZ': 'BARBOSA', 'BOLIVAR': 'BARBOSA', 'GUAVATA': 'BARBOSA',
    'PUENTE NACIONAL': 'BARBOSA', 'ALBANIA': 'BARBOSA', 'FLORIAN': 'BARBOSA', 'LA BELLEZA': 'BARBOSA',
    'LA PAZ': 'BARBOSA', 'SUCRE': 'BARBOSA', 'AGUADA': 'BARBOSA', 'CHIPATA': 'BARBOSA',
    'SAN GIL': 'SAN GIL', 'BARICHARA': 'SAN GIL', 'PINCHOTE': 'SAN GIL', 'CURITI': 'SAN GIL',
    'ARATOCA': 'SAN GIL', 'SOCORRO': 'SAN GIL', 'CHARALA': 'SAN GIL', 'OIBA': 'SAN GIL',
    'VALLE DE SAN JOSE': 'SAN GIL', 'VILLANUEVA': 'SAN GIL', 'PARAMO': 'SAN GIL', 'MOGOTES': 'SAN GIL',
    'ONZAGA': 'SAN GIL', 'CONFINES': 'SAN GIL', 'COROMORO': 'SAN GIL', 'OCAMONTE': 'SAN GIL',
    'HATO': 'SAN GIL', 'CABRERA': 'SAN GIL', 'ZAPATOCA': 'SAN GIL',
    'BUCARAMANGA': 'BUCARAMANGA', 'GIRON': 'BUCARAMANGA', 'LEBRIJA': 'BUCARAMANGA', 'RIONEGRO': 'BUCARAMANGA',
    'EL PLAYON': 'BUCARAMANGA', 'PLAYON': 'BUCARAMANGA', 'MATANZA': 'BUCARAMANGA', 'SURATA': 'BUCARAMANGA',
    'TONA': 'BUCARAMANGA', 'CALIFORNIA': 'BUCARAMANGA', 'VETAS': 'BUCARAMANGA', 'BERLIN': 'BUCARAMANGA',
    'PIEDECUESTA': 'PIEDECUESTA', 'LA MESA DE LOS SANTOS': 'PIEDECUESTA', 'LOS SANTOS': 'PIEDECUESTA',
    'MESA DE LOS SANTOS': 'PIEDECUESTA', 'RUITOQUE': 'PIEDECUESTA', 'MONTECRISTO': 'PIEDECUESTA',
    'FLORIDABLANCA': 'FLORIDABLANCA',
    'EL CARMEN DE CHUCURI': 'EL CARMEN DE CHUCURI', 'EL CARMEN': 'EL CARMEN DE CHUCURI',
    'SAN VICENTE DE CHUCURI': 'EL CARMEN DE CHUCURI', 'SAN VICENTE': 'EL CARMEN DE CHUCURI',
    'CIMITARRA': 'CIMITARRA', 'LANDAZURI': 'CIMITARRA', 'PUERTO PARRA': 'CIMITARRA',
    'EL PEÑON': 'CIMITARRA', 'JORDAN': 'CIMITARRA', 'SANTA HELENA DEL OPON': 'CIMITARRA',
    'MALAGA': 'MALAGA', 'SAN JOSE DE MIRANDA': 'MALAGA', 'MIRANDA': 'MALAGA', 'MOLAGAVITA': 'MALAGA',
    'SAN ANDRES': 'MALAGA', 'GUACA': 'MALAGA', 'CERRITO': 'MALAGA', 'CAPITANEJO': 'MALAGA',
    'MACARAVITA': 'MALAGA', 'SAN MIGUEL': 'MALAGA', 'ENCISO': 'MALAGA', 'CONCEPCION': 'MALAGA',
    'CARCASI': 'MALAGA',
    'SABANA DE TORRES': 'SABANA DE TORRES', 'SABANA': 'SABANA DE TORRES', 'PUERTO WILCHES': 'SABANA DE TORRES',
    'BARRANCABERMEJA': 'SABANA DE TORRES', 'POZO 4': 'SABANA DE TORRES'
}

def normalizar_zona(mun, zona_raw):
    z = str(zona_raw or '').strip().upper()
    if z == 'SABANA': return 'SABANA DE TORRES'
    if z == 'EL CARMEN': return 'EL CARMEN DE CHUCURI'
    if z == 'SANGIL': return 'SAN GIL'
    if z in ZONAS_OFICIALES: return z
    
    m = str(mun or '').strip().upper()
    if m in MUNICIPIO_A_ZONA:
        return MUNICIPIO_A_ZONA[m]
    for key, val in MUNICIPIO_A_ZONA.items():
        if key in m: return val
    return 'BUCARAMANGA'

def limpiar_telefono_simple(val):
    if not val: return ''
    s = str(val).strip()
    try:
        if 'E' in s.upper() and not ('/' in s or '-' in s):
            f = float(s)
            s = str(int(f))
    except: pass
    digits = re.sub(r'\D', '', s)
    if len(digits) == 10 and digits.startswith('3'):
        return digits
    if len(digits) == 12 and digits.startswith('573'):
        return digits[2:]
    m = re.search(r'3\d{9}', digits)
    if m: return m.group(0)
    return digits if len(digits) >= 7 else ''

def parsear_telefonos_complejo(val_tel, val_respaldo=''):
    raw = f"{val_tel or ''} /// {val_respaldo or ''}".strip()
    if not raw or raw == '///':
        return ('', '', '', '')
    
    contacto_nombre = ''
    contacto_cargo = ''
    
    txt_lower = raw.lower()
    if 'rector' in txt_lower:
        contacto_cargo = 'RECTOR'
    elif 'profe' in txt_lower or 'docente' in txt_lower:
        contacto_cargo = 'DOCENTE / REEMPLAZO'
    elif 'viviente' in txt_lower:
        contacto_cargo = 'VIVIENTE DEL PREDIO'
    elif 'dueñ' in txt_lower:
        contacto_cargo = 'PROPIETARIO'
        
    m_name = re.search(r'(?:profe|docente|dayana|francisco|marlene|daniella|omar naranjo|piedad otero)\s*([a-zA-ZáéíóúÁÉÍÓÚñÑ\s]+)', raw, re.IGNORECASE)
    if m_name:
        contacto_nombre = m_name.group(0).strip().upper()
        
    tokens = re.split(r'[/,;\n\r]|(?:\s+[-–—]\s+)|(?:--+)|(?:\s+[yo]\s+)', raw)
    encontrados = []
    for t in tokens:
        clean = limpiar_telefono_simple(t)
        if clean and clean not in encontrados:
            encontrados.append(clean)
            
    p1 = encontrados[0] if len(encontrados) > 0 else ''
    p2 = encontrados[1] if len(encontrados) > 1 else ''
    extras = encontrados[2:] if len(encontrados) > 2 else []
    
    if extras:
        p2 = f"{p2}, {', '.join(extras)}" if p2 else ', '.join(extras)
        
    return (p1, p2, contacto_nombre, contacto_cargo)

def dms_a_decimal(coord_str):
    if not coord_str: return ('', '')
    s = str(coord_str).strip()
    m_dec = re.search(r'([-+]?\d{1,2}[.,]\d+)\s*[,;\s/]\s*([-+]?\d{1,3}[.,]\d+)', s)
    if m_dec:
        lat = float(m_dec.group(1).replace(',', '.'))
        lng = float(m_dec.group(2).replace(',', '.'))
        if lng > 0: lng = -lng
        return (f"{lat:.6f}", f"{lng:.6f}")
        
    patron = r'(\d+)°\s*(\d+)[\'’′]\s*([\d.]+)[\"”″]?\s*([NSEWnsew])'
    matches = list(re.finditer(patron, s))
    if len(matches) >= 2:
        def conv(m):
            deg = float(m.group(1))
            mn = float(m.group(2))
            sec = float(m.group(3))
            direct = m.group(4).upper()
            dec = deg + (mn / 60.0) + (sec / 3600.0)
            if direct in ['S', 'W']: dec = -dec
            return dec
        lat = conv(matches[0])
        lng = conv(matches[1])
        if lng > 0: lng = -lng
        return (f"{lat:.6f}", f"{lng:.6f}")
        
    m_comp = re.search(r'(\d{6,8})\s*[-]\s*(\d{6,8})', s)
    if m_comp:
        lat_raw = m_comp.group(1)
        lng_raw = m_comp.group(2)
        lat = float(lat_raw[:1] + '.' + lat_raw[1:])
        lng = -float(lng_raw[:2] + '.' + lng_raw[2:])
        return (f"{lat:.6f}", f"{lng:.6f}")
        
    return ('', '')

def clean_dane(d):
    s = str(d or '').strip()
    try:
        if 'E' in s.upper():
            return str(int(float(s)))
    except: pass
    digits = re.sub(r'\D', '', s)
    return digits

# ==============================================================================
# 3. TRANSFORMADORES POR TABLA
# ==============================================================================

def sanear_actividades():
    print("-> Saneando Actividades...")
    rows = read_sheet('BD TICKETS.xlsx', 'Actividades')
    h = rows[0]
    correciones = {
        'ACT-0005': 'MANTENIMIENTO CORRECTIVO ESCUELA URBANA',
        'ACT-0007': 'MANTENIMIENTO CORRECTIVO CLIENTE FIBRA OPTICA',
        'ACT-0008': 'MANTENIMIENTO PREVENTIVO CLIENTE FIBRA OPTICA',
        'ACT-0010': 'INSTALACION CLIENTE FIBRA OPTICA',
        'ACT-0012': 'INSTALACION CLIENTES RADIO REFERIDO',
        'ACT-0013': 'INSTALACION CLIENTE CORPORATIVO',
        'ACT-0016': 'DESINSTALAR ESCUELA',
        'ACT-0017': 'DESINSTALACION CLIENTE FIBRA',
        'ACT-0019': 'DESINSTALACION CLIENTE CORPORATIVO',
        'ACT-0020': 'DESINSTALACION INFRAESTRUCTURA',
        'ACT-0024': 'TRASLADO CLIENTE CORPORATIVO',
        'ACT-0028': 'MANTENIMIENTO PREVENTIVO ESCUELA'
    }
    nuevas_filas = [h]
    for r in rows[1:]:
        aid = r[0].strip()
        if aid in correciones:
            r[1] = correciones[aid]
        nuevas_filas.append(r)
        
    # Añadir las 4 actividades operativas internas
    idx_next = len(nuevas_filas)
    nuevas_ops = [
        (f"ACT-{idx_next:04d}", 'MANTENIMIENTO DE VEHICULO (MOTO / CARRO)', '0.0', '1.0', 'Mantenimiento preventivo, correctivo o cambio de aceite de flota vehicular', 'INTERNO', 'SI'),
        (f"ACT-{idx_next+1:04d}", 'LOGISTICA Y ENVIO / RECOGIDA DE ENCOMIENDAS', '0.0', '1.0', 'Recepción, despacho y logística de encomiendas y traslados de bodega', 'INTERNO', 'SI'),
        (f"ACT-{idx_next+2:04d}", 'DILIGENCIAS ADMINISTRATIVAS / CORRESPONSAL BANCARIO', '0.0', '1.0', 'Gestiones bancarias, pagos operativos y trámites administrativos en campo', 'INTERNO', 'SI'),
        (f"ACT-{idx_next+3:04d}", 'ESTUDIO DE FACTIBILIDAD / VIABILIDAD TECNICA EN SITIO', '0.0', '2.0', 'Estudio de viabilidad técnica de línea de vista (LOS) o factibilidad FTTH', 'INTERNO', 'SI')
    ]
    for no in nuevas_ops:
        nuevas_filas.append(list(no))
    return nuevas_filas

def sanear_materiales():
    print("-> Saneando Materiales (539 ítems oficiales)...")
    rows_orig = read_sheet('data/originales/BD DE MATERIALES.xlsx', 'BASE MATERIALES')
    h_orig = rows_orig[0]
    idx_nom = h_orig.index('NOMBRE')
    idx_tipo = h_orig.index('TIPO')
    idx_ref = h_orig.index('REFERENCIA')
    idx_marca = h_orig.index('MARCA')
    idx_tec = h_orig.index('TECNOLOGIA')
    idx_und = h_orig.index('UND')
    
    headers_dest = ['material_id', 'nombre', 'tipo', 'referencia', 'marca', 'tecnologia', 'unidad', 'activo']
    nuevas_filas = [headers_dest]
    
    for i, r in enumerate(rows_orig[1:], start=1):
        nom = r[idx_nom].strip() if idx_nom < len(r) else ''
        if not nom: continue
        tipo_raw = r[idx_tipo].strip().upper() if idx_tipo < len(r) else 'EQUIPO'
        if 'CONSUM' in tipo_raw: tipo = 'CONSUMIBLE'
        elif 'HERRAM' in tipo_raw: tipo = 'HERRAMIENTA'
        else: tipo = 'EQUIPO'
        
        ref = r[idx_ref].strip() if idx_ref < len(r) else ''
        if re.match(r'^\d{5}(\.0+)?$', ref):
            try:
                f_val = float(ref)
                if 35000 <= f_val <= 65000:
                    ref = ''
            except: pass
        marca = r[idx_marca].strip() if idx_marca < len(r) else ''
        tec = r[idx_tec].strip() if idx_tec < len(r) else ''
        
        und_raw = r[idx_und].strip().upper() if idx_und < len(r) else 'UND'
        if 'MTR' in und_raw or 'METRO' in und_raw or 'MTS' in und_raw or 'M' == und_raw: unidad = 'MTS'
        elif 'KIT' in und_raw: unidad = 'KIT'
        else: unidad = 'UND'
        
        mat_id = f"MAT-{i:04d}"
        nuevas_filas.append([mat_id, nom, tipo, ref, marca, tec, unidad, 'SI'])
    return nuevas_filas

def sanear_frecuencias_nodos():
    print("-> Saneando Frecuencias_Nodos...")
    rows = read_sheet('BD TICKETS.xlsx', 'Frecuencias_Nodos')
    h = rows[0]
    idx_nom = h.index('nodo_nombre')
    nuevas = [h]
    for r in rows[1:]:
        nom = r[idx_nom].strip() if idx_nom < len(r) else ''
        if nom.upper() == 'SALTO BUENOS AIRES':
            r[idx_nom] = 'NODO TORRE BUENOS AIRES'
        elif nom.upper() == 'TORRE CURITI':
            r[idx_nom] = 'NODO TORRE CURITI'
        nuevas.append(r)
    return nuevas

def sanear_usuarios():
    print("-> Saneando Usuarios...")
    rows = read_sheet('BD TICKETS.xlsx', 'Usuarios')
    h = rows[0]
    idx_ced = h.index('cedula') if 'cedula' in h else -1
    nuevas = [h]
    for r in rows[1:]:
        if idx_ced >= 0 and idx_ced < len(r):
            r[idx_ced] = limpiar_telefono_simple(r[idx_ced])
        nuevas.append(r)
    return nuevas

def sanear_tecnicos():
    print("-> Saneando Tecnicos...")
    rows = read_sheet('BD TICKETS.xlsx', 'Tecnicos')
    h = rows[0]
    idx_ced = h.index('cedula') if 'cedula' in h else -1
    idx_cel = h.index('celular') if 'celular' in h else -1
    idx_zona = h.index('zona_cobertura') if 'zona_cobertura' in h else -1
    nuevas = [h]
    for r in rows[1:]:
        if idx_ced >= 0 and idx_ced < len(r):
            r[idx_ced] = limpiar_telefono_simple(r[idx_ced])
        if idx_cel >= 0 and idx_cel < len(r):
            r[idx_cel] = limpiar_telefono_simple(r[idx_cel])
        if idx_zona >= 0 and idx_zona < len(r):
            r[idx_zona] = normalizar_zona('', r[idx_zona])
        nuevas.append(r)
    return nuevas

def sanear_infraestructura(map_coords_escuelas):
    print("-> Saneando Infraestructura (410 nodos)...")
    rows_tk = read_sheet('BD TICKETS.xlsx', 'Infraestructura')
    h_tk = rows_tk[0]
    
    # Cargar datos enriquecidos de BD INFRAESTRUCTURA original
    rows_orig = read_sheet('data/originales/BD INFRAESTRUCTURA.xlsx', 'BASE DE DATOS INFRAESTRUCTURA')
    h_orig = rows_orig[0]
    idx_id_o = h_orig.index('ID')
    idx_prop_o = h_orig.index('PROPIETARIO')
    idx_tel_o = h_orig.index('TELEFONO PROPIETARIO')
    idx_coords_o = h_orig.index('COORDENADAS')
    map_orig = {r[idx_id_o].strip(): r for r in rows_orig[1:] if idx_id_o < len(r) and r[idx_id_o].strip()}
    
    idx_id = h_tk.index('infra_id')
    idx_nom = h_tk.index('nombre')
    idx_mun = h_tk.index('municipio')
    idx_zona = h_tk.index('zona')
    idx_lat = h_tk.index('latitud')
    idx_lng = h_tk.index('longitud')
    idx_tel = h_tk.index('telefono_contacto')
    idx_resp_tel = h_tk.index('telefono_respaldo')
    idx_resp_nom = h_tk.index('contacto_respaldo_nombre')
    idx_resp_cargo = h_tk.index('contacto_respaldo_cargo')
    idx_activo = h_tk.index('activo')
    
    nuevas = [h_tk]
    for r in rows_tk[1:]:
        nid = r[idx_id].strip() if idx_id < len(r) else ''
        nom = r[idx_nom].strip() if idx_nom < len(r) else ''
        mun = r[idx_mun].strip() if idx_mun < len(r) else ''
        
        # Desactivar/Retirar INF396 que pasa a Clientes
        if nid == 'INF396':
            r[idx_activo] = 'NO'
            
        # Normalizar zona
        r[idx_zona] = normalizar_zona(mun, r[idx_zona])
        
        # Coordenadas
        lat_curr = r[idx_lat].strip() if idx_lat < len(r) else ''
        lng_curr = r[idx_lng].strip() if idx_lng < len(r) else ''
        
        # Si tiene coordenadas DMS en crudo
        if '°' in lat_curr or '°' in lng_curr:
            c_lat, c_lng = dms_a_decimal(f"{lat_curr} {lng_curr}")
            if c_lat and c_lng:
                r[idx_lat] = c_lat
                r[idx_lng] = c_lng
        elif not lat_curr or not lng_curr:
            # Rescatar de escuelas rurales si es un rebote en escuela
            matched_esc = False
            for k_esc, coords in map_coords_escuelas.items():
                if k_esc in nom.upper():
                    r[idx_lat] = coords[0]
                    r[idx_lng] = coords[1]
                    matched_esc = True
                    break
            if not matched_esc and nid in map_orig:
                o_c = map_orig[nid][idx_coords_o].strip() if idx_coords_o < len(map_orig[nid]) else ''
                c_lat, c_lng = dms_a_decimal(o_c)
                if c_lat and c_lng:
                    r[idx_lat] = c_lat
                    r[idx_lng] = c_lng
                    
        # Parsear teléfonos y contactos múltiples
        t_orig = r[idx_tel].strip() if idx_tel < len(r) else ''
        t_resp = r[idx_resp_tel].strip() if idx_resp_tel < len(r) else ''
        
        # Si está vacío el teléfono, intentar enriquecer de BD INFRAESTRUCTURA
        if not t_orig and nid in map_orig:
            t_orig = map_orig[nid][idx_tel_o].strip() if idx_tel_o < len(map_orig[nid]) else ''
            
        p1, p2, c_nom, c_cargo = parsear_telefonos_complejo(t_orig, t_resp)
        r[idx_tel] = p1
        r[idx_resp_tel] = p2
        if c_nom: r[idx_resp_nom] = c_nom
        if c_cargo: r[idx_resp_cargo] = c_cargo
        
        # Si el propietario está en BD INFRAESTRUCTURA y no hay contacto
        idx_cnt = h_tk.index('nombre_contacto')
        if not r[idx_cnt].strip() and nid in map_orig:
            r[idx_cnt] = map_orig[nid][idx_prop_o].strip() if idx_prop_o < len(map_orig[nid]) else ''
            
        nuevas.append(r)
    return nuevas

def sanear_escuelas():
    print("-> Saneando Escuelas (1,592 sedes activas)...")
    # Base activa canónica: BD ESCUELAS 3.xlsx
    rows3 = read_sheet('data/originales/BD ESCUELAS 3.xlsx', 'BASE DE DATOS')
    
    # Base complementaria de contactos y coordenadas: BD ESCUELAS 2.xlsx
    rows2 = read_sheet('data/originales/BD ESCUELAS 2.xlsx', 'INFORMACION')
    h2 = rows2[0]
    idx_dane_2 = h2.index('CODIGO DANE')
    idx_coords_2 = h2.index('COORDENADAS')
    idx_est_2 = h2.index('ESTABLECIMIENTO_EDUCATIVO')
    idx_doc_2 = h2.index('NOMBRE DOCENTE')
    idx_tel_2 = h2.index('TELEFONO')
    idx_rec_2 = h2.index('NOMBRE RECTOR')
    idx_mail_2 = h2.index('CORREO_CONTACTO')
    idx_nodo_2 = h2.index('NODOS')
    
    map2 = {}
    for r in rows2[1:]:
        cd = clean_dane(r[idx_dane_2]) if idx_dane_2 < len(r) else ''
        if cd: map2[cd] = r

    headers_dest = [
        'escuela_id', 'codigo_dane', 'establecimiento', 'sede', 'municipio',
        'tecnologia', 'ancho_banda', 'nodo', 'latitud', 'longitud',
        'telefono', 'contacto_docente', 'zona_sede', 'zona', 'fallas',
        'activo', 'fecha_creacion', 'telefono_respaldo', 'contacto_respaldo_nombre',
        'contacto_respaldo_cargo', 'proveedor_red'
    ]
    
    nuevas = [headers_dest]
    map_coords_escuelas = {} # para inyectar en rebotes
    
    for i, r in enumerate(rows3[1:], start=1):
        dane_raw = r[3] if len(r)>3 else ''
        dane = clean_dane(dane_raw)
        sede = r[4].strip() if len(r)>4 else ''
        mun = r[5].strip() if len(r)>5 else ''
        zona_raw = r[8].strip() if len(r)>8 else ''
        zona = normalizar_zona(mun, zona_raw)
        prov = r[15].strip().upper() if len(r)>15 else 'RED OCA'
        if not prov: prov = 'RED OCA'
        tec = r[17].strip() if len(r)>17 else 'R.F'
        bw = r[20].strip() if len(r)>20 else ''
        tel3 = r[22].strip() if len(r)>22 else ''
        
        # Enriquecer de BD 2
        r2 = map2.get(dane)
        est = r2[idx_est_2].strip() if r2 and idx_est_2 < len(r2) else sede
        nodo = r2[idx_nodo_2].strip() if r2 and idx_nodo_2 < len(r2) else ''
        docente = r2[idx_doc_2].strip() if r2 and idx_doc_2 < len(r2) else ''
        tel2 = r2[idx_tel_2].strip() if r2 and idx_tel_2 < len(r2) else ''
        rector = r2[idx_rec_2].strip() if r2 and idx_rec_2 < len(r2) else ''
        mail = r2[idx_mail_2].strip() if r2 and idx_mail_2 < len(r2) else ''
        
        coords_raw = r2[idx_coords_2].strip() if r2 and idx_coords_2 < len(r2) else ''
        lat, lng = dms_a_decimal(coords_raw)
        
        p1, p2, c_nom, c_cargo = parsear_telefonos_complejo(tel3 or tel2)
        if not c_nom and rector:
            c_nom = rector
            c_cargo = 'RECTOR'
            
        esc_id = f"ESC-{i:04d}"
        nuevas.append([
            esc_id, dane, est, sede, mun, tec, bw, nodo, lat, lng,
            p1, docente, 'RURAL', zona, '0', 'SI', '2026-11-09',
            p2, c_nom, c_cargo, prov
        ])
        
        if lat and lng:
            for w in sede.upper().split():
                if len(w) > 4: map_coords_escuelas[w] = (lat, lng)
                
    return nuevas, map_coords_escuelas

def sanear_clientes():
    print("-> Saneando Clientes...")
    rows_tk = read_sheet('BD TICKETS.xlsx', 'Clientes')
    h_tk = rows_tk[0]
    
    # Cargar BD GLOBAL para enriquecer
    rows_glob = read_sheet('data/originales/BD GLOBAL DE LA EMPRESA (PRINCIPAL DE CLIENTES).xlsx', 'Sheet1')
    h_glob = rows_glob[0]
    idx_abon_g = h_glob.index('N° Abonado')
    idx_doc_g = h_glob.index('Documento')
    idx_nom_g = h_glob.index('Nombre')
    idx_ape_g = h_glob.index('Apellido')
    idx_tel_g = h_glob.index('Teléfono')
    idx_dir_g = h_glob.index('Dirección')
    idx_coords_g = h_glob.index('Latitud y Longitud')
    idx_mac_g = h_glob.index('MAC Equipo')
    idx_ip_g = h_glob.index('IP Activa')
    idx_grupo_g = h_glob.index('Grupo Afinidad')
    
    def norm_text(s): return ''.join([c for c in str(s).upper() if c.isalnum()])
    
    map_glob = {}
    for r in rows_glob[1:]:
        full_nom = f"{r[idx_nom_g]} {r[idx_ape_g]}".strip()
        doc = r[idx_doc_g].strip() if idx_doc_g < len(r) else ''
        tel = r[idx_tel_g].strip() if idx_tel_g < len(r) else ''
        coords = r[idx_coords_g].strip() if idx_coords_g < len(r) else ''
        abon = r[idx_abon_g].strip() if idx_abon_g < len(r) else ''
        dir_c = r[idx_dir_g].strip() if idx_dir_g < len(r) else ''
        ip_c = r[idx_ip_g].strip() if idx_ip_g < len(r) else ''
        mac_c = r[idx_mac_g].strip() if idx_mac_g < len(r) else ''
        g = r[idx_grupo_g].strip() if idx_grupo_g < len(r) else ''
        info = {
            'nom': full_nom, 'doc': doc, 'tel': tel, 'coords': coords,
            'abon': abon, 'dir': dir_c, 'ip': ip_c, 'mac': mac_c, 'grupo': g
        }
        if full_nom: map_glob[norm_text(full_nom)] = info
        if doc and len(doc) >= 6: map_glob[norm_text(doc)] = info

    headers_dest = [
        'cliente_id', 'nombre_completo', 'municipio', 'tecnologia', 'ancho_banda',
        'nodo', 'latitud', 'longitud', 'telefono', 'zona', 'fallas', 'activo',
        'fecha_creacion', 'telefono_respaldo', 'contacto_respaldo_nombre',
        'contacto_respaldo_cargo', 'numero_abonado', 'documento', 'direccion', 'ip_wan'
    ]
    
    idx_id = h_tk.index('cliente_id')
    idx_nom = h_tk.index('nombre_completo')
    idx_mun = h_tk.index('municipio')
    idx_tec = h_tk.index('tecnologia')
    idx_bw = h_tk.index('ancho_banda')
    idx_nodo = h_tk.index('nodo')
    idx_lat = h_tk.index('latitud')
    idx_lng = h_tk.index('longitud')
    idx_tel = h_tk.index('telefono')
    idx_zona = h_tk.index('zona')
    idx_activo = h_tk.index('activo')
    idx_fecha = h_tk.index('fecha_creacion')
    idx_resp_tel = h_tk.index('telefono_respaldo')
    
    nuevas = [headers_dest]
    max_cli_num = 0
    clientes_procesados = set()
    
    PATRONES_OPERATIVOS = ['MOTO', 'ENCOMIENDA', 'VEHICULO', 'CARRO', 'CORRESPONSAL', 'BODEGA BUCARAMANGA', 'OFICINA NATURA', 'VIABILIDAD ']
    
    for r in rows_tk[1:]:
        cid = r[idx_id].strip() if idx_id < len(r) else ''
        nom = r[idx_nom].strip() if idx_nom < len(r) else ''
        mun = r[idx_mun].strip() if idx_mun < len(r) else ''
        
        # 1. Depurar las 52 tareas operativas ficticias
        if any(pat in nom.upper() for pat in PATRONES_OPERATIVOS):
            continue
            
        m_num = re.search(r'CLI-(\d+)', cid)
        if m_num: max_cli_num = max(max_cli_num, int(m_num.group(1)))
        
        # 2. Normalizar nombres y extraer sufijos de municipio
        nom_limpio = nom
        for pref in ['RENOVACION ', 'RENOVACIÓN ', 'VIABILIDAD ', 'INSTALACION ', 'INSTALACIÓN ']:
            if nom_limpio.upper().startswith(pref): nom_limpio = nom_limpio[len(pref):]
            
        # Detectar sufijos como -BOLIVAR, -BARBOSA, -BERLIN
        m_suf = re.search(r'^(.*?)\s*[-]\s*([A-ZÁÉÍÓÚÑ\s]+)$', nom_limpio)
        nodo_extraido = ''
        if m_suf:
            parte1 = m_suf.group(1).strip()
            parte2 = m_suf.group(2).strip().upper()
            if parte2 in MUNICIPIO_A_ZONA:
                nom_limpio = parte1
                if not mun: mun = parte2
            elif 'SALTO' in parte2 or 'TORRE' in parte2:
                nom_limpio = parte1
                nodo_extraido = parte2
                
        # Normalizar Cajasan
        if 'CAJASAN' in nom.upper():
            if 'SOTOMAYOR' in nom.upper(): nom_limpio = 'CAJASAN - SEDE SOTOMAYOR'
            elif 'PUERTA DEL SOL' in nom.upper(): nom_limpio = 'CAJASAN - SEDE PUERTA DEL SOL'
            elif 'LAGOS' in nom.upper(): nom_limpio = 'CAJASAN - COLEGIO LAGOS'
            elif 'LAS VEGAS' in nom.upper(): nom_limpio = 'CAJASAN - CLUB LAS VEGAS CIMITARRA'
            elif 'GUARIGUA' in nom.upper(): nom_limpio = 'CAJASAN - HOTEL GUARIGUA SAN GIL'
            elif 'BARRANCA' in nom.upper(): nom_limpio = 'CAJASAN - SEDE BARRANCABERMEJA'
            elif 'TOPOCORO' in nom.upper(): nom_limpio = 'CAJASAN - SEDE RECREACIONAL TOPOCORO'
            elif 'CAMPO ALEGRE' in nom.upper(): nom_limpio = 'CAJASAN - SEDE CAMPO ALEGRE'
            elif 'ACUARELA' in nom.upper(): nom_limpio = 'CAJASAN - CLUB ACUARELA MESA DE LOS SANTOS'
            else: nom_limpio = f"CAJASAN - SEDE {mun or 'CENTRAL'}"
            
        # Normalizar Clientes de Infraestructura (Saltos)
        if 'SALTO' in nom.upper() or 'TORRE' in nom.upper():
            if '-' in nom_limpio:
                partes = nom_limpio.split('-')
                nom_limpio = partes[0].strip()
                nodo_extraido = partes[1].strip()
            else:
                nodo_extraido = nom_limpio
                nom_limpio = f"{nom_limpio} (CLIENTE INFRAESTRUCTURA)"
                
        # Zona
        zona = normalizar_zona(mun, r[idx_zona])
        
        # Tecnología inferida si está vacía
        tec = r[idx_tec].strip() if idx_tec < len(r) else ''
        if not tec:
            if zona in ['BUCARAMANGA', 'PIEDECUESTA', 'FLORIDABLANCA']:
                tec = 'FIBRAOPTICA'
            else:
                tec = 'RADIOENLACE'
                
        # Teléfonos
        t_orig = r[idx_tel].strip() if idx_tel < len(r) else ''
        t_resp = r[idx_resp_tel].strip() if idx_resp_tel < len(r) else ''
        p1, p2, c_nom, c_cargo = parsear_telefonos_complejo(t_orig, t_resp)
        
        # Coordenadas
        lat_c = r[idx_lat].strip() if idx_lat < len(r) else ''
        lng_c = r[idx_lng].strip() if idx_lng < len(r) else ''
        
        # Nodo
        nodo_c = r[idx_nodo].strip() if idx_nodo < len(r) else ''
        if not nodo_c and nodo_extraido: nodo_c = nodo_extraido
        
        # Enriquecer desde BD GLOBAL si cruza
        g_match = map_glob.get(norm_text(nom_limpio)) or map_glob.get(norm_text(nom))
        abon = ''
        doc = ''
        dir_c = ''
        ip_c = ''
        if g_match:
            abon = g_match['abon']
            doc = g_match['doc']
            dir_c = g_match['dir']
            ip_c = g_match['ip']
            if not p1 and g_match['tel']: p1 = limpiar_telefono_simple(g_match['tel'])
            if (not lat_c or not lng_c) and g_match['coords']:
                lat_d, lng_d = dms_a_decimal(g_match['coords'])
                if lat_d and lng_d:
                    lat_c = lat_d
                    lng_c = lng_d
                    
        nodo_final = nodo_c if nodo_c else (mun or zona)
        nuevas.append([
            cid, nom_limpio, mun, tec, r[idx_bw], nodo_final,
            lat_c, lng_c, p1, zona, '0', 'SI', r[idx_fecha],
            p2, c_nom, c_cargo, abon, doc, dir_c, ip_c
        ])
        clientes_procesados.add(norm_text(nom_limpio))

    # Incorporar INF396 como cliente corporativo
    max_cli_num += 1
    nuevas.append([
        f"CLI-{max_cli_num:04d}", 'CLIENTE CORPORATIVO FIBRA DIAMANTE - URBAMARES',
        'BUCARAMANGA', 'FIBRAOPTICA', '100', 'URBAMARES', '7.105844', '-73.114837',
        '3128944515', 'BUCARAMANGA', '0', 'SI', '2026-11-09',
        '', '', '', 'OC-DIAMANTE', '890201213', 'SECTOR DIAMANTE BUCARAMANGA', '10.20.30.40'
    ])
    
    # Incorporar clientes activos de BD GLOBAL no presentes en BD TICKETS
    for r in rows_glob[1:]:
        grupo = r[idx_grupo_g].strip().upper() if idx_grupo_g < len(r) else ''
        # Filtrar solo grupos de clientes reales
        if any(cg in grupo for cg in ['CLIENTES RADIO', 'CORPORATIVOS', 'FLORA CLUB', 'CORTESIA', 'MONTECRISTO', 'RUITOQUE']):
            nom_g = f"{r[idx_nom_g]} {r[idx_ape_g]}".strip()
            k = norm_text(nom_g)
            if k and k not in clientes_procesados:
                max_cli_num += 1
                mun_g = r[16].strip() if len(r)>16 else ''
                zona_g = normalizar_zona(mun_g, r[17] if len(r)>17 else '')
                tec_g = 'RADIOENLACE' if 'RADIO' in grupo else 'FIBRAOPTICA'
                coords_g = r[idx_coords_g].strip() if idx_coords_g < len(r) else ''
                lat_g, lng_g = dms_a_decimal(coords_g)
                tel_g = limpiar_telefono_simple(r[idx_tel_g]) if idx_tel_g < len(r) else ''
                doc_g = r[idx_doc_g].strip() if idx_doc_g < len(r) else ''
                abon_g = r[idx_abon_g].strip() if idx_abon_g < len(r) else ''
                dir_g = r[idx_dir_g].strip() if idx_dir_g < len(r) else ''
                ip_g = r[idx_ip_g].strip() if idx_ip_g < len(r) else ''
                
                nuevas.append([
                    f"CLI-{max_cli_num:04d}", nom_g, mun_g, tec_g, '10', 'NODO PRINCIPAL',
                    lat_g, lng_g, tel_g, zona_g, '0', 'SI', '2026-11-09',
                    '', '', '', abon_g, doc_g, dir_g, ip_g
                ])
                clientes_procesados.add(k)
                
    return nuevas

# ==============================================================================
# 4. ORQUESTADOR MAESTRO Y AUDITORÍA
# ==============================================================================

def sanear_y_fusionar_todo():
    print("======================================================================")
    print("INICIANDO SANEAMIENTO MAESTRO DE BASE DE DATOS (TELEOPS OCA TICS)")
    print("======================================================================")
    
    # 1. Escuelas y coordenadas
    escuelas_clean, map_coords_escuelas = sanear_escuelas()
    
    # 2. Infraestructura
    infra_clean = sanear_infraestructura(map_coords_escuelas)
    
    # 3. Clientes
    clientes_clean = sanear_clientes()
    
    # 4. Materiales
    materiales_clean = sanear_materiales()
    
    # 5. Actividades
    actividades_clean = sanear_actividades()
    
    # 6. Frecuencias
    frecuencias_clean = sanear_frecuencias_nodos()
    
    # 7. Usuarios y Técnicos
    usuarios_clean = sanear_usuarios()
    tecnicos_clean = sanear_tecnicos()
    
    import datetime

    def serial_a_fecha_legible(val):
        if not val: return ''
        s = str(val).strip()
        if re.match(r'^\d{5}(\.\d+)?$', s):
            try:
                f = float(s)
                if 35000 <= f <= 65000:
                    epoch = datetime.datetime(1899, 12, 30)
                    dt = epoch + datetime.timedelta(days=f)
                    if dt.hour == 0 and dt.minute == 0 and dt.second == 0:
                        return dt.strftime('%Y-%m-%d')
                    return dt.strftime('%Y-%m-%d %H:%M:%S')
            except: pass
        return s

    def sanear_fechas_tabla(rows):
        if not rows: return rows
        h = rows[0]
        date_cols = [i for i, c in enumerate(h) if 'FECHA' in c.upper()]
        if not date_cols: return rows
        nuevas = [h]
        for r in rows[1:]:
            row_c = list(r)
            for dc in date_cols:
                if dc < len(row_c):
                    row_c[dc] = serial_a_fecha_legible(row_c[dc])
            nuevas.append(row_c)
        return nuevas

    def limpiar_notacion_cientifica_tabla(rows):
        if not rows: return rows
        nuevas = [rows[0]]
        for r in rows[1:]:
            row_c = list(r)
            for i, val in enumerate(row_c):
                s = str(val).strip()
                if re.match(r'^[0-9]+(\.[0-9]+)?[eE][+-]?[0-9]+$', s):
                    try:
                        row_c[i] = str(int(round(float(s))))
                    except: pass
            nuevas.append(row_c)
        return nuevas

    # 8. Hojas históricas y de notificaciones que se preservan y formatean
    print("-> Preservando y formateando fechas en Tickets, Asignaciones, Históricos y Notificaciones...")
    tickets_rows = sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Tickets'))
    asig_rows = sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Asignaciones'))
    audit_rows = limpiar_notacion_cientifica_tabla(sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Registro_Cambios')))
    
    # Nuevas hojas de arquitectura histórica y notificaciones incorporadas por el usuario
    tk_hist = sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Tickets_Historico'))
    asig_hist = sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Asignaciones_Historico'))
    audit_hist = limpiar_notacion_cientifica_tabla(sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Registro_Cambios_Historico')))
    notif_log = sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Notificaciones_Log'))
    config_notif = sanear_fechas_tabla(read_sheet('BD TICKETS.xlsx', 'Config_Notificaciones'))
    
    sheets_dict = {
        'Usuarios': sanear_fechas_tabla(usuarios_clean),
        'Notificaciones_Log': notif_log,
        'Tickets_Historico': tk_hist,
        'Asignaciones_Historico': asig_hist,
        'Registro_Cambios_Historico': audit_hist,
        'Frecuencias_Nodos': sanear_fechas_tabla(frecuencias_clean),
        'Config_Notificaciones': config_notif,
        'Tickets': tickets_rows,
        'Clientes': sanear_fechas_tabla(clientes_clean),
        'Escuelas': sanear_fechas_tabla(escuelas_clean),
        'Materiales': materiales_clean,
        'Infraestructura': sanear_fechas_tabla(infra_clean),
        'Actividades': actividades_clean,
        'Tecnicos': tecnicos_clean,
        'Asignaciones': asig_rows,
        'Registro_Cambios': audit_rows
    }
    
    os.makedirs('data', exist_ok=True)
    salida = 'data/BD_TICKETS_SANEADA.xlsx'
    create_xlsx(salida, sheets_dict)
    
    print("\n======================================================================")
    print("SANEAMIENTO FINALIZADO EXITOSAMENTE")
    print(f"Archivo generado: {salida}")
    print("======================================================================")
    for sh, rows in sheets_dict.items():
        print(f" - Hoja {sh:26}: {len(rows)-1:5d} registros (Headers: {len(rows[0])} cols)")

if __name__ == '__main__':
    sanear_y_fusionar_todo()
