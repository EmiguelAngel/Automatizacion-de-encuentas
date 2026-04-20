const { chromium } = require('playwright');

(async () => {
  const normalizeText = (text) => text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const findQuestionByTitle = async (page, questionTitle) => {
    const normalizedTitle = normalizeText(questionTitle);
    const items = page.locator('div[role="listitem"]');
    const itemsCount = await items.count();

    for (let i = 0; i < itemsCount; i++) {
      const item = items.nth(i);
      const itemText = await item.innerText();
      const normalizedItemText = normalizeText(itemText || '');

      if (normalizedItemText.includes(normalizedTitle) || normalizedTitle.includes(normalizedItemText)) {
        return item;
      }
    }

    return null;
  };

  const findQuestionByTitleCandidates = async (page, titleCandidates) => {
    const items = page.locator('div[role="listitem"]');
    const itemsCount = await items.count();
    const normalizedCandidates = titleCandidates.map((t) => normalizeText(t));

    for (let i = 0; i < itemsCount; i++) {
      const item = items.nth(i);
      const itemText = normalizeText((await item.innerText()) || '');
      if (normalizedCandidates.some((candidate) => itemText.includes(candidate) || candidate.includes(itemText))) {
        return item;
      }
    }

    return null;
  };

  const findQuestionByNumber = async (page, questionNumber) => {
    const items = page.locator('div[role="listitem"]');
    const itemsCount = await items.count();
    const marker = `${questionNumber}.`;

    for (let i = 0; i < itemsCount; i++) {
      const item = items.nth(i);
      const itemText = (await item.innerText()) || '';
      if (itemText.includes(marker)) {
        return item;
      }
    }

    return null;
  };

  const clickOptionInQuestion = async (page, questionTitle, optionText) => {
    const question = await findQuestionByTitle(page, questionTitle);
    const normalizedOption = normalizeText(optionText);

    if (question) {
      await question.waitFor({ state: 'visible', timeout: 10000 });
      await question.scrollIntoViewIfNeeded();
      const controls = question.locator('[role="radio"], [role="checkbox"]');
      const controlsCount = await controls.count();

      for (let i = 0; i < controlsCount; i++) {
        const control = controls.nth(i);
        const rawLabel = (await control.getAttribute('aria-label')) || (await control.innerText());
        const normalizedLabel = normalizeText(rawLabel || '');

        if (normalizedLabel.includes(normalizedOption) || normalizedOption.includes(normalizedLabel)) {
          await control.click();
          return;
        }
      }

      // Respaldo 1: buscar texto visible dentro de la pregunta con comparaci?n normalizada.
      const textCandidates = question.locator('span, div');
      const textCandidatesCount = await textCandidates.count();
      for (let i = 0; i < textCandidatesCount; i++) {
        const candidate = textCandidates.nth(i);
        if (!(await candidate.isVisible())) {
          continue;
        }
        const candidateText = normalizeText((await candidate.innerText()) || '');
        if (candidateText.includes(normalizedOption) || normalizedOption.includes(candidateText)) {
          await candidate.click();
          return;
        }
      }

      // Respaldo 2: intento literal dentro de la pregunta.
      await question.getByText(optionText).first().click();
      return;
    }

    // Fallback: en algunos formularios el texto de la pregunta var?a.
    await page.getByText(optionText).first().click();
  };

  const fillShortAnswerInQuestion = async (page, questionTitle, value, fallbackIndex) => {
    const question = await findQuestionByTitle(page, questionTitle);

    if (question) {
      const localInputs = question.locator('input[type="text"], input[type="email"], input[type="tel"], textarea, [role="textbox"]');
      const localCount = await localInputs.count();
      for (let i = 0; i < localCount; i++) {
        const input = localInputs.nth(i);
        if (await input.isVisible()) {
          await input.fill(value);
          return;
        }
      }
    }

    const allInputs = page.locator('input[type="text"], input[type="email"], input[type="tel"], textarea, [role="textbox"]');
    const allCount = await allInputs.count();
    if (allCount === 0) {
      throw new Error(`No se encontr? ning?n campo de texto para: ${questionTitle}`);
    }

    if (typeof fallbackIndex === 'number') {
      await allInputs.nth(fallbackIndex).fill(value);
      return;
    }

    for (let i = allCount - 1; i >= 0; i--) {
      const input = allInputs.nth(i);
      if (await input.isVisible()) {
        await input.fill(value);
        return;
      }
    }

    throw new Error(`No se encontr? campo de texto visible para: ${questionTitle}`);
  };

  const clickOptionInQuestionByIndex = async (page, questionIndex, optionText) => {
    const question = page.locator('div[role="listitem"]').nth(questionIndex);
    await question.waitFor({ state: 'visible', timeout: 10000 });
    await question.scrollIntoViewIfNeeded();
    const normalizedOption = normalizeText(optionText);

    const controls = question.locator('[role="radio"], [role="checkbox"]');
    const controlsCount = await controls.count();

    for (let i = 0; i < controlsCount; i++) {
      const control = controls.nth(i);
      const rawLabel = (await control.getAttribute('aria-label')) || (await control.innerText()) || '';
      const normalizedLabel = normalizeText(rawLabel);
      if (normalizedLabel.includes(normalizedOption) || normalizedOption.includes(normalizedLabel)) {
        await control.click();
        return;
      }
    }

    await question.getByText(optionText).first().click();
  };

  const clickOptionInQuestionByTitleCandidates = async (page, titleCandidates, optionText) => {
    const question = await findQuestionByTitleCandidates(page, titleCandidates);
    if (!question) {
      throw new Error(`No se encontr? la pregunta con candidatos: ${titleCandidates.join(' | ')}`);
    }

    await question.scrollIntoViewIfNeeded();
    const normalizedOption = normalizeText(optionText);

    const controls = question.locator('[role="radio"], [role="checkbox"]');
    const controlsCount = await controls.count();
    for (let i = 0; i < controlsCount; i++) {
      const control = controls.nth(i);
      const rawLabel = (await control.getAttribute('aria-label')) || (await control.innerText()) || '';
      const normalizedLabel = normalizeText(rawLabel);
      if (normalizedLabel.includes(normalizedOption) || normalizedOption.includes(normalizedLabel)) {
        await control.click();
        return;
      }
    }

    await question.getByText(optionText).first().click();
  };

  const clickOptionInQuestionByNumber = async (page, questionNumber, optionText) => {
    const question = await findQuestionByNumber(page, questionNumber);
    if (!question) {
      throw new Error(`No se encontr? la pregunta ${questionNumber}.`);
    }

    await question.scrollIntoViewIfNeeded();
    const normalizedOption = normalizeText(optionText);
    const controls = question.locator('[role="radio"], [role="checkbox"]');
    const controlsCount = await controls.count();

    for (let i = 0; i < controlsCount; i++) {
      const control = controls.nth(i);
      const rawLabel = (await control.getAttribute('aria-label')) || (await control.innerText()) || '';
      const normalizedLabel = normalizeText(rawLabel);
      if (normalizedLabel.includes(normalizedOption) || normalizedOption.includes(normalizedLabel)) {
        await control.click();
        return;
      }
    }

    await question.getByText(optionText).first().click();
  };

  const fillLastVisibleTextInput = async (page, value) => {
    const allInputs = page.locator('input[type="text"], input[type="email"], textarea, [role="textbox"]');
    const count = await allInputs.count();
    for (let i = count - 1; i >= 0; i--) {
      const input = allInputs.nth(i);
      if (await input.isVisible()) {
        await input.fill(value);
        return;
      }
    }
    throw new Error('No se encontr? un campo visible para correo');
  };

  // Generar 30 usuarios con respuestas variadas para "Encuesta Euphoria Lashes"
  const autorizacionDatos = ['Si autorizo'];
  const rangoEdad = ['Menor a 18 anos', '18 a 25 anos', '26 a 35 anos', '36 a 45 anos', 'Mas de 45 anos'];
  const ocupacion = ['Estudiante', 'Empleado (a)', 'Independiente', 'Ama de casa'];
  const ciudadResidencia = ['Popayan', 'Cali', 'Medellin'];
  const servicioRealizado = ['Punto a punto', 'Pelo a pelo', 'Lifting de pestanas', 'Pestanas en tira (completas)'];
  const propositoUso = [
    'Uso personal o maquillaje diario',
    'Eventos especiales (Fiestas, celebraciones, etc..)',
    'Trabajo con belleza o estetica',
    'No suelo utilizarlas con frecuencia'
  ];
  const frecuenciaUso = ['Quincenal', 'Mensual', 'Trimestral', 'Ocasiones especiales'];
  const acabadoPreferido = ['Natural', 'Volumen medio', 'Volumen intenso', 'Mixto', 'No tiene preferencia'];
  const aspectoFundamental = ['Calidad', 'Precio', 'Cumplimiento en la entrega', 'Tiempo de espera'];
  const quienAplica = ['Yo misma', 'Una profesional de la belleza', 'Una amiga o familiar'];
  const importanciaDuracion = ['Muy importante', 'Importante', 'Poco importante', 'No es importante'];
  const factorDecisionCompra = [
    'Recomendacioon de otras personas',
    'Publicidad en redes sociales',
    'Precio del producto',
    'Calidad del producto'
  ];
  const presupuesto = ['Menos de $15.000', 'Entre $15.000 y $20.0000', 'Entre $20.000 y $25.000', 'Entre $25.000 y $30.000', 'Mas $30.000'];
  const entregaProducto = ['Domicilio', 'Recoger personalmente el producto', 'Envio a otra ciudad', 'No tiene preferencia'];
  const pagoDomicilio = [
    'Si, sin problema',
    'Si, siempre que el costo sea economico',
    'Depende del valor del domicilio',
    'No estaria dispuesto (a) a pagar domicilio'
  ];
  const lugarCompra = ['Tienda fisica', 'Redes sociales', 'Catalogo fisico'];
  const confianzaEnRedes = [
    'Opiniones de otros clientes',
    'Fotografias reales del producto',
    'Informacion clara del producto',
    'Atencion rapida por mensajes'
  ];
  const medioPromociones = ['Instagram', 'Facebook', 'WhatsApp', 'Tik Tok'];
  const contenidoAtractivo = [
    'Fotografias del producto',
    'Videos demostrativos (Tips de como usar)',
    'Opiniones de los clientes',
    'Promociones o descuentos'
  ];
  const promocionMotiva = [
    'Descuentos en el precio',
    'Productos adicionales como obsequios',
    'Promociones por tiempo limitado',
    'Combos de productos'
  ];
  const recomendacionMarca = [
    'Si, definitivamente la recomendaria',
    'Probablemente la recomendaria',
    'No estoy seguro (a)',
    'Probablemente no la recomendaria',
    'No la recomendaria'
  ];
  const nombres = ['Sofia', 'Valentina', 'Camila', 'Isabella', 'Daniela', 'Laura', 'Maria', 'Paula', 'Juliana', 'Andrea'];
  const apellidos = ['Gomez', 'Rodriguez', 'Martinez', 'Lopez', 'Garcia', 'Hernandez', 'Ramirez', 'Torres', 'Vargas', 'Castro'];

  const usuarios = [];
  for (let i = 1; i <= 30; i++) {
    const nombreBase = nombres[Math.floor(Math.random() * nombres.length)];
    const apellidoBase = apellidos[Math.floor(Math.random() * apellidos.length)];
    const nombreCompleto = `${nombreBase} ${apellidoBase}`;
    const emailBase = `${nombreBase}.${apellidoBase}`.toLowerCase();

    usuarios.push({
      nombre: nombreCompleto,
      email: `${emailBase}${i}@example.com`,
      telefono: `3${Math.floor(100000000 + Math.random() * 900000000)}`,
      aceptaDatos: autorizacionDatos[0],
      edad: rangoEdad[Math.floor(Math.random() * rangoEdad.length)],
      ocupacionPrincipal: ocupacion[Math.floor(Math.random() * ocupacion.length)],
      ciudad: ciudadResidencia[Math.floor(Math.random() * ciudadResidencia.length)],
      servicio: servicioRealizado[Math.floor(Math.random() * servicioRealizado.length)],
      proposito: propositoUso[Math.floor(Math.random() * propositoUso.length)],
      frecuencia: frecuenciaUso[Math.floor(Math.random() * frecuenciaUso.length)],
      acabado: acabadoPreferido[Math.floor(Math.random() * acabadoPreferido.length)],
      aspectoClave: aspectoFundamental[Math.floor(Math.random() * aspectoFundamental.length)],
      aplicador: quienAplica[Math.floor(Math.random() * quienAplica.length)],
      duracion: importanciaDuracion[Math.floor(Math.random() * importanciaDuracion.length)],
      factorCompra: factorDecisionCompra[Math.floor(Math.random() * factorDecisionCompra.length)],
      presupuestoCompra: presupuesto[Math.floor(Math.random() * presupuesto.length)],
      entrega: entregaProducto[Math.floor(Math.random() * entregaProducto.length)],
      pagoEnvio: pagoDomicilio[Math.floor(Math.random() * pagoDomicilio.length)],
      dondeCompra: lugarCompra[Math.floor(Math.random() * lugarCompra.length)],
      confianza: confianzaEnRedes[Math.floor(Math.random() * confianzaEnRedes.length)],
      medioPromo: medioPromociones[Math.floor(Math.random() * medioPromociones.length)],
      contenido: contenidoAtractivo[Math.floor(Math.random() * contenidoAtractivo.length)],
      promoIdeal: promocionMotiva[Math.floor(Math.random() * promocionMotiva.length)],
      recomienda: recomendacionMarca[Math.floor(Math.random() * recomendacionMarca.length)]
    });
  }

  // Lanzar el navegador
  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  for (let i = 0; i < usuarios.length; i++) {
    const usuario = usuarios[i];
    console.log(`Procesando usuario ${i + 1}: ${usuario.nombre}`);

    try {
      // Navegar al formulario
      await page.goto('https://docs.google.com/forms/d/e/1FAIpQLSfH4a1lwreBIB55Xx9fdsKwQ6dYD1-kNNwkz_Mi7STwNAdNiQ/viewform?usp=publish-editor');
      await page.waitForLoadState('networkidle');

      // Preguntas de texto
      await fillShortAnswerInQuestion(page, 'Nombre Completo', usuario.nombre);
      await fillShortAnswerInQuestion(page, 'Correo Electr', usuario.email);
      await fillShortAnswerInQuestion(page, 'Numero de telefono', usuario.telefono);

      // Preguntas de opcion unica
      await clickOptionInQuestion(page, 'Proteccion de Datos Personales', usuario.aceptaDatos);
      await clickOptionInQuestion(page, 'rango de edad', usuario.edad);
      await clickOptionInQuestion(page, 'ocupacion principal', usuario.ocupacionPrincipal);
      await clickOptionInQuestion(page, 'ciudad o municipio reside', usuario.ciudad);
      await clickOptionInQuestion(page, 'alguno de los siguientes servicios de pestanas', usuario.servicio);
      await clickOptionInQuestion(page, 'con que proposito suele usar pestanas', usuario.proposito);
      await clickOptionInQuestion(page, 'con que frecuencia usa o usaria pestanas punto a punto', usuario.frecuencia);
      await clickOptionInQuestion(page, 'tipo de acabado prefiere', usuario.acabado);
      await clickOptionInQuestion(page, 'aspectos le resulta fundamental', usuario.aspectoClave);
      await clickOptionInQuestion(page, 'quien suele aplicar las pestanas', usuario.aplicador);
      await clickOptionInQuestion(page, 'que tan importante es para usted que las pestanas tengan buena duracion', usuario.duracion);
      await clickOptionInQuestion(page, 'factor influye mas en su decision de compra', usuario.factorCompra);
      await clickOptionInQuestion(page, 'cuanto estaria dispuesta a pagar por pestanas punto a punto', usuario.presupuestoCompra);
      await clickOptionInQuestion(page, 'como prefiere usted recibir los productos', usuario.entrega);
      await clickOptionInQuestion(page, 'en caso de solicitar un domicilio', usuario.pagoEnvio);
      await clickOptionInQuestion(page, 'donde prefiere comprar productos de belleza', usuario.dondeCompra);
      await clickOptionInQuestion(page, 'aspecto le genera mayor confianza al comprar pestanas por redes sociales', usuario.confianza);
      await clickOptionInQuestion(page, 'por que medio prefiere usted conocer promociones', usuario.medioPromo);
      await clickOptionInQuestion(page, 'tipo de contenido le llama mas la atencion', usuario.contenido);
      await clickOptionInQuestion(page, 'tipo de promociones le motivan mas', usuario.promoIdeal);
      await clickOptionInQuestion(page, 'estaria usted dispuesto (a) a recomendar una marca de pestanas', usuario.recomienda);

      // Enviar
      await page.click('text="Enviar"');

      // Esperar confirmaci?n
      await page.waitForURL('**/formResponse');

      console.log(`Usuario ${i + 1} enviado exitosamente.`);
    } catch (error) {
      console.error(`Error con usuario ${i + 1}: ${error.message}`);
      await page.screenshot({ path: `error-usuario-${i + 1}.png` });
    }

    // Pausa entre env?os
    await page.waitForTimeout(5000);
  }

  await browser.close();
  console.log('Proceso completado.');
})();
