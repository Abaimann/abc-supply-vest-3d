import { CATALOG_PRODUCTS } from './products.js';

const gridEl = document.getElementById('catalog-grid');
const dialog = document.getElementById('product-dialog');
const dialogTitle = document.getElementById('dialog-product-title');
const dialogStage = document.getElementById('dialog-stage');
const dialogThumbs = document.getElementById('dialog-thumbs');
const dialogSummary = document.getElementById('dialog-summary');
const dialogSpecs = document.getElementById('dialog-specs');
const dialogMockupLink = document.getElementById('dialog-mockup-link');

function createPlaceholderNode() {
  const wrap = document.createElement('div');
  wrap.className = 'media-placeholder';
  wrap.innerHTML =
    '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M18 10l8 12v32H14V18l4-8zm28 0l-8 12v32h12V18l-4-8z"/><path d="M26 22h12v32H26z"/><path d="M17 32h7v10h-7zm23 0h7v10h-7z"/></svg><span>Foto vest menyusul</span>';
  return wrap;
}

function openProductDialog(product) {
  dialogTitle.textContent = product.name;
  dialogSummary.textContent = product.summary;

  const renderStagePhoto = (src, alt) => {
    dialogStage.innerHTML = '';
    if (src) {
      const img = document.createElement('img');
      img.src = src;
      img.alt = alt;
      img.width = 360;
      img.height = 480;
      dialogStage.appendChild(img);
    } else {
      dialogStage.appendChild(createPlaceholderNode());
    }
  };

  if (product.gallery && product.gallery.length > 0) {
    renderStagePhoto(product.gallery[0].src, `${product.name} - ${product.gallery[0].label}`);
    dialogThumbs.hidden = false;
    dialogThumbs.innerHTML = '';
    product.gallery.forEach((g, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dialog-thumb-btn';
      btn.setAttribute('aria-pressed', String(idx === 0));
      btn.setAttribute('aria-label', g.label);
      const thumbImg = document.createElement('img');
      thumbImg.src = g.src;
      thumbImg.alt = g.label;
      thumbImg.width = 72;
      thumbImg.height = 72;
      btn.appendChild(thumbImg);
      btn.addEventListener('click', () => {
        dialogThumbs.querySelectorAll('.dialog-thumb-btn').forEach((b) => {
          b.setAttribute('aria-pressed', String(b === btn));
        });
        renderStagePhoto(g.src, `${product.name} - ${g.label}`);
      });
      dialogThumbs.appendChild(btn);
    });
  } else {
    renderStagePhoto(product.image, product.name);
    dialogThumbs.hidden = true;
    dialogThumbs.innerHTML = '';
  }

  dialogSpecs.innerHTML = '';
  product.specs.forEach(([dtText, ddText]) => {
    const row = document.createElement('div');
    row.className = 'dialog-row';
    const dt = document.createElement('dt');
    dt.textContent = dtText;
    const dd = document.createElement('dd');
    dd.textContent = ddText;
    row.append(dt, dd);
    dialogSpecs.appendChild(row);
  });

  dialogMockupLink.hidden = !product.has3dMockup;
  dialogMockupLink.href = './mockup.html';

  dialog.showModal();
}

function renderCatalog() {
  gridEl.innerHTML = '';

  CATALOG_PRODUCTS.forEach((product) => {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.tabIndex = 0;
    card.setAttribute('role', 'button');
    card.setAttribute('aria-label', `Lihat detail ${product.name}`);

    const mediaBox = document.createElement('div');
    mediaBox.className = 'product-media';

    if (product.image) {
      const imgMain = document.createElement('img');
      imgMain.className = product.hoverImage
        ? 'product-img product-img--main has-alt'
        : 'product-img product-img--main';
      imgMain.src = product.image;
      imgMain.alt = product.name;
      imgMain.width = 360;
      imgMain.height = 480;
      mediaBox.appendChild(imgMain);

      if (product.hoverImage) {
        const imgAlt = document.createElement('img');
        imgAlt.className = 'product-img product-img--alt';
        imgAlt.src = product.hoverImage;
        imgAlt.alt = `${product.name} tampak belakang`;
        imgAlt.width = 360;
        imgAlt.height = 480;
        mediaBox.appendChild(imgAlt);
      }
    } else {
      mediaBox.appendChild(createPlaceholderNode());
    }

    card.appendChild(mediaBox);

    const titleEl = document.createElement('h2');
    titleEl.className = 'product-title';
    titleEl.textContent = product.name;
    card.appendChild(titleEl);

    const descEl = document.createElement('p');
    descEl.className = 'product-desc';
    descEl.textContent = product.summary;
    card.appendChild(descEl);

    card.addEventListener('click', () => openProductDialog(product));
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openProductDialog(product);
      }
    });

    gridEl.appendChild(card);
  });
}

document.getElementById('btn-close-dialog').addEventListener('click', () => dialog.close());
document.getElementById('btn-dialog-done').addEventListener('click', () => dialog.close());

renderCatalog();
