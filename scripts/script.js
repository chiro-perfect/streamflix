document.addEventListener('DOMContentLoaded', () => {
    // ===================================================
    // CONFIGURATION TMDB API
    // ===================================================
    const BASE_URL = 'https://api.themoviedb.org/3';
    const IMAGE_BASE_URL = 'https://image.tmdb.org/t/p';
    
    const POSTER_SIZE = 'w300'; 

    // Éléments de la Modale
    const detailModalOverlay = document.getElementById('detail-modal-overlay');
    const detailModalContent = document.getElementById('detail-modal');
    const closeModalButton = document.getElementById('close-modal'); 
    
    // ===================================================
    // GESTION "MA LISTE" (LOCAL STORAGE)
    // ===================================================
    const MY_LIST_STORAGE_KEY = 'streamflix-my-list';

    function getMyList() {
        try {
            const list = localStorage.getItem(MY_LIST_STORAGE_KEY);
            return list ? JSON.parse(list) : [];
        } catch (e) {
            console.error("Erreur lors de la lecture de Ma Liste dans localStorage", e);
            return [];
        }
    }

    function saveMyList(list) {
        try {
            localStorage.setItem(MY_LIST_STORAGE_KEY, JSON.stringify(list));
        } catch (e) {
            console.error("Erreur lors de la sauvegarde de Ma Liste dans localStorage", e);
        }
    }

    /**
     * Ajoute ou retire un élément de Ma Liste et met à jour le bouton de la modale.
     */
    function toggleMyListItem(item) {
        const list = getMyList();
        const type = item.media_type || (item.title ? 'movie' : 'tv');
        
        // Nous enregistrons un objet simplifié
        const itemToSave = {
            id: item.id,
            type: type,
            title: item.title || item.name,
            poster_path: item.poster_path,
            vote_average: item.vote_average
        };
        
        const index = list.findIndex(i => i.id === itemToSave.id && i.type === itemToSave.type);

        if (index === -1) {
            // Ajouter l'élément
            list.push(itemToSave);
            showToast(`'${itemToSave.title}' a été ajouté à Ma Liste !`);
        } else {
            // Retirer l'élément
            list.splice(index, 1);
            showToast(`'${itemToSave.title}' a été retiré de Ma Liste.`);
        }

        saveMyList(list);
        updateMyListButtonState(itemToSave.id, itemToSave.type);
        
        // Si nous sommes sur la page Ma Liste, rafraîchissons l'affichage
        if (window.location.pathname.includes('/maliste.html')) {
            loadMyListPage();
        }
    }

    /**
     * Met à jour l'état visuel du bouton 'Ma Liste' dans la modale.
     */
    function updateMyListButtonState(id, type) {
        const list = getMyList();
        const isItemInList = list.some(i => i.id === id && i.type === type);
        const buttons = [
            detailModalContent.querySelector('.my-list-button'),
            document.getElementById('hero-my-list-button')
        ];

        buttons.forEach(button => {
            if (!button) return;
            button.textContent = isItemInList ? '✓ Ma Liste' : '+ Ma Liste';
            button.className = `button ${isItemInList ? 'tertiary-button' : 'secondary-button'} my-list-button`;
        });
    }

    // Fonction de notification "Toast" (remplace alert())
    function showToast(message) {
        let toast = document.getElementById('custom-toast');
        if (!toast) {
            toast = document.createElement('div');
            toast.id = 'custom-toast';
            // Styles minimalistes pour l'affichage (idéalement à mettre dans base.css)
            toast.style.position = 'fixed';
            toast.style.bottom = '20px';
            toast.style.left = '50%';
            toast.style.transform = 'translateX(-50%)';
            toast.style.backgroundColor = 'rgba(229, 9, 20, 0.9)'; // Utilisation de l'accent (Netflix Red pour bien accentuée la couleur de netflix et du coup pouvoir bien voir le message)
            toast.style.color = '#fff';
            toast.style.padding = '10px 20px';
            toast.style.borderRadius = '25px';
            toast.style.zIndex = '10000';
            toast.style.opacity = '0';
            toast.style.transition = 'opacity 0.4s ease-in-out, transform 0.4s ease-in-out';
            toast.style.pointerEvents = 'none';
            document.body.appendChild(toast);
        }
        
        toast.textContent = message;
        toast.classList.remove('hide', 'show');
        toast.style.opacity = '1';
        
        // Cacher après 3 secondes
        setTimeout(() => {
            toast.style.opacity = '0';
        }, 3000);
    }
    
    // ===================================================
    // FONCTIONS API
    // ===================================================

    async function apiFetch(url) {
        const requestUrl = new URL(url, `${BASE_URL}/`);
        if (requestUrl.origin !== 'https://api.themoviedb.org' || !requestUrl.pathname.startsWith('/3/')) {
            throw new Error('URL TMDB non autorisée.');
        }

        const apiPath = `${requestUrl.pathname.slice(2)}${requestUrl.search}`;
        const response = await fetch(`/api/tmdb?path=${encodeURIComponent(apiPath)}`, {
            headers: { accept: 'application/json' },
            signal: AbortSignal.timeout(12000)
        });
        if (!response.ok) {
            const error = new Error(`Erreur API : ${response.status}`);
            error.status = response.status;
            throw error;
        }
        return response.json();
    }

    function getCatalogErrorMessage(error) {
        if (error?.status === 503) {
            return 'Le catalogue est en maintenance. La configuration du service TMDB est requise.';
        }
        if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
            return 'La connexion prend trop de temps. Vérifiez votre réseau et réessayez.';
        }
        return 'Le catalogue ne répond pas pour le moment. Réessayez dans quelques instants.';
    }

    function renderCatalogError(container, error, retry) {
        if (!container) return;
        container.replaceChildren();
        const panel = document.createElement('div');
        panel.className = 'catalogue-error';
        panel.setAttribute('role', 'alert');
        const message = document.createElement('p');
        message.textContent = getCatalogErrorMessage(error);
        const button = document.createElement('button');
        button.className = 'button catalogue-retry';
        button.type = 'button';
        button.textContent = 'Réessayer';
        button.addEventListener('click', retry);
        panel.append(message, button);
        container.appendChild(panel);
    }

    function renderEmptyCatalog(container) {
        if (!container) return;
        container.replaceChildren();
        const message = document.createElement('p');
        message.className = 'empty-catalog-message';
        message.textContent = 'Aucun titre disponible pour le moment.';
        container.appendChild(message);
    }

    function renderHeroError(error) {
        const hero = document.querySelector('.hero-section');
        const title = document.querySelector('.hero-title');
        const description = document.querySelector('.hero-description');
        const primaryButton = document.querySelector('.primary-button');
        const listButton = document.getElementById('hero-my-list-button');
        if (hero) {
            hero.dataset.state = 'error';
            hero.style.backgroundImage = '';
        }
        if (title) title.textContent = 'Votre prochaine séance vous attend';
        if (description) description.textContent = getCatalogErrorMessage(error);
        if (primaryButton) {
            primaryButton.textContent = 'Réessayer';
            primaryButton.disabled = false;
            primaryButton.onclick = () => fetchContent('trending/all/week', '#row-trending', true);
        }
        if (listButton) listButton.hidden = true;
    }

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, character => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#39;'
        })[character]);
    }


    // ===================================================
    // CHARGEMENT DES FILMS (LIGNES/GRILLE)
    // ===================================================
    async function fetchContent(endpoint, containerSelector, isHero = false) {
        try {
            // Simplification de la logique de pagination : on charge toujours la première page
            const url = `${BASE_URL}/${endpoint}?language=fr-FR&page=1`;
            const data = await apiFetch(url);
            const content = Array.isArray(data.results) ? data.results : [];

            if (isHero && content.length > 0) {
                const heroItem = content[Math.floor(Math.random() * Math.min(10, content.length))];
                updateHeroSection(heroItem);
            } else if (isHero) {
                renderHeroError(new Error('Aucun contenu reçu.'));
            } 
            
            if (!isHero || containerSelector.startsWith('#row-')) {
                if (content.length) displayContentCards(content, containerSelector);
                else renderEmptyCatalog(document.querySelector(containerSelector));
            }

        } catch (error) {
            console.error('Erreur lors du chargement des contenus:', error);
            if (isHero) renderHeroError(error);
            const container = document.querySelector(containerSelector);
            renderCatalogError(container, error, () => fetchContent(endpoint, containerSelector, isHero));
        }
    }

// ===================================================
// GESTION DU HERO SECTION
// ===================================================
function updateHeroSection(item) {
    const heroSection = document.querySelector('.hero-section');
    const titleElement = document.querySelector('.hero-title');
    const descriptionElement = document.querySelector('.hero-description');

    if (!heroSection) {
        console.warn("Avertissement: L'élément DOM '.hero-section' est introuvable. Skip Hero update.");
        return; 
    }
    heroSection.dataset.state = 'ready';
    
    const backdropPath = item.backdrop_path || item.poster_path;
    if (backdropPath) {
        heroSection.style.backgroundImage = `url('${IMAGE_BASE_URL}/original${backdropPath}')`;
    }
    
    titleElement.textContent = item.title || item.name;
    
    const overview = item.overview || "Aucune description disponible. Plongez dans l'action, l'aventure et l'émotion.";
    
    if (descriptionElement) {
        descriptionElement.textContent = overview.substring(0, 200) + (overview.length > 200 ? '...' : '');
    }
    
    const mediaType = item.media_type || (item.title ? 'movie' : 'tv');
    const primaryButton = document.querySelector('.primary-button');
    if (primaryButton) {
        primaryButton.textContent = '▶ Regarder';
        primaryButton.disabled = false;
        primaryButton.onclick = () => showContentDetails(item.id, mediaType);
    }

    const myListButton = document.getElementById('hero-my-list-button');
    if (myListButton) {
        myListButton.hidden = false;
        myListButton.onclick = () => toggleMyListItem(item);
        updateMyListButtonState(item.id, mediaType);
    }
}

    // ===================================================
    // AFFICHAGE DES CARTES & GESTION DU CLIC
    // ===================================================
    function displayContentCards(items, containerSelector, clearContainer = true) {
        const container = document.querySelector(containerSelector);
        if (!container) return;

        if (clearContainer) {
            container.innerHTML = '';
        }
        
        // Limite le nombre de films si l'attribut data-limit est présent
        const limit = container.dataset.limit ? parseInt(container.dataset.limit) : null;
        const itemsToDisplay = limit ? items.slice(0, limit) : items;
        
        // Si Ma Liste est vide et qu'on est sur la page Ma Liste, n'affiche rien.
        if (window.location.pathname.includes('/maliste.html') && itemsToDisplay.length === 0) {
             container.innerHTML = '<p id="empty-list-message">Votre liste est vide. Ajoutez des films ou séries pour les retrouver ici !</p>';
             return;
        }
        if (itemsToDisplay.length === 0) {
            renderEmptyCatalog(container);
            return;
        }

        itemsToDisplay.forEach(item => {
            if (typeof item.poster_path !== 'string' || !/^\/[\w./-]+$/.test(item.poster_path)) return;

            // La logique pour déterminer mediaType est un peu fragile.
            // Utilisons item.media_type si disponible, sinon devinons.
            let mediaType = item.media_type || (item.title ? 'movie' : 'tv');

            const card = document.createElement('div');
            card.className = 'movie-card';
            card.setAttribute('tabindex', '0');
            card.setAttribute('role', 'button');
            card.dataset.itemId = item.id; 
            card.dataset.mediaType = mediaType; 

            const posterUrl = `${IMAGE_BASE_URL}/${POSTER_SIZE}${item.poster_path}`;
            const title = String(item.title || item.name || 'Sans titre');

            card.innerHTML = `
                <img src="${posterUrl}" alt="Affiche de: ${escapeHtml(title)}" loading="lazy">
                <div class="card-title-overlay">${escapeHtml(title)}</div>
            `;

            card.setAttribute('aria-label', `Afficher la fiche de ${title}`);
            card.addEventListener('click', () => {
                showContentDetails(item.id, mediaType);
            });
            card.addEventListener('keydown', event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    showContentDetails(item.id, mediaType);
                }
            });

            container.appendChild(card);
        });
    }

    // ===================================================
    // GESTION DES DÉTAILS (MODALE)
    // ===================================================
    async function showContentDetails(id, type) {
        detailModalOverlay.classList.add('visible');
        detailModalOverlay.classList.remove('hidden');
        detailModalContent.innerHTML = '<button id="close-modal" aria-label="Fermer la fenêtre de détail" class="close-button text-button">✕</button><p id="modal-loading-message">Chargement des détails...</p>';

        try {
            const url = `${BASE_URL}/${type}/${id}?language=fr-FR&append_to_response=credits`;
            const data = await apiFetch(url);
            renderModalContent(data, type);
        } catch (error) {
            console.error(`Erreur lors du chargement des détails du ${type}:`, error);
            const message = document.getElementById('modal-loading-message');
            if (message) message.textContent = 'Impossible de charger les détails. Veuillez réessayer.';
        }
    }

    function renderModalContent(item, type) {
        const title = String(item.title || item.name || 'Sans titre');
        const releaseDate = (item.release_date || item.first_air_date || 'N/A').split('-')[0];
        const runtime = item.runtime || (Array.isArray(item.episode_run_time) && item.episode_run_time.length ? `${item.episode_run_time[0]} min (par épisode)` : null);
        const score = Number(item.vote_average);
        const voteAverage = Number.isFinite(score) && score > 0 ? score.toFixed(1) : 'N/A';
        const posterPath = typeof item.poster_path === 'string' && /^\/[\w./-]+$/.test(item.poster_path) ? item.poster_path : null;
        const overview = String(item.overview || 'Aucune description disponible.');
        const genres = (Array.isArray(item.genres) ? item.genres : [])
            .map(genre => `<span>${escapeHtml(genre.name)}</span>`).join('');
        const credits = item.credits || {};
        const director = (Array.isArray(credits.crew) ? credits.crew : [])
            .find(crew => crew.job === 'Director' || crew.job === 'Creator');
        const cast = (Array.isArray(credits.cast) ? credits.cast : [])
            .slice(0, 5).map(member => escapeHtml(member.name)).join(', ');
        const isMovie = type === 'movie';
        const safeType = isMovie ? 'movie' : 'tv';
        const safeId = /^\d+$/.test(String(item.id)) ? String(item.id) : '';
        
        // --- LOGIQUE MA LISTE ---
        const isItemInList = getMyList().some(i => i.id === item.id && i.type === type);
        const myListButtonText = isItemInList ? '✓ Ma Liste' : '+ Ma Liste';
        const myListButtonClass = isItemInList ? 'tertiary-button' : 'secondary-button';
        // -------------------------
        
        const mediaPlayerContent = `
            <div class="detail-player-area">
                ${safeId ? `<a class="button primary-button" href="https://www.themoviedb.org/${safeType}/${safeId}" target="_blank" rel="noopener noreferrer">Voir sur TMDB</a>` : ''}
                <button class="button ${myListButtonClass} my-list-button">${myListButtonText}</button>
            </div>
        `;
        detailModalContent.innerHTML = `
            <button id="close-modal" aria-label="Fermer la fenêtre de détail" class="close-button text-button">✕</button>
            <div class="detail-view">
                ${posterPath ? `<div class="detail-poster-container"><img src="${IMAGE_BASE_URL}/w500${posterPath}" alt="Affiche détaillée de ${escapeHtml(title)}" class="detail-poster"></div>` : ''}
                <div class="detail-info">
                    ${mediaPlayerContent}
                    <h2>${escapeHtml(title)}</h2>
                    <div class="detail-metadata">
                        <span>${voteAverage} / 10</span>
                        <span>${escapeHtml(releaseDate)}</span>
                        ${runtime ? `<span>${escapeHtml(runtime)}</span>` : ''}
                    </div>
                    <p class="detail-overview">${escapeHtml(overview)}</p>
                    <div class="detail-genres"><strong>Genres :</strong> ${genres || '<span>Non renseignés</span>'}</div>
                    <p><strong>${isMovie ? 'Réalisateur' : 'Créateurs'} :</strong> ${escapeHtml(director?.name || 'Non renseigné')}</p>
                    <p><strong>Distribution :</strong> ${cast || 'Non renseignée'}</p>
                </div>
            </div>
        `;
        
        // --- AJOUT DU LISTENER POUR LE BOUTON MA LISTE ---
        const myListButton = detailModalContent.querySelector('.my-list-button');
        if (myListButton) {
            myListButton.addEventListener('click', () => {
                toggleMyListItem(item);
            });
        }
        
        document.getElementById('close-modal').addEventListener('click', hideModal);
        
        detailModalContent.classList.remove('modal-mode-lecteur');
    }
    
    function hideModal() {
        detailModalOverlay.classList.remove('visible');
        setTimeout(() => detailModalOverlay.classList.add('hidden'), 400); 
    }

    if (closeModalButton) {
        closeModalButton.addEventListener('click', hideModal);
    }
    
    detailModalOverlay.addEventListener('click', (e) => {
        if (e.target === detailModalOverlay) {
            hideModal();
        }
    });


// ===================================================
// GESTION DES FILTRES ET DE LA RECHERCHE
// ===================================================
let searchTimeout;

function setupFilters(contentType) {
    const searchBar = document.getElementById('search-bar');
    const genreFilter = document.getElementById('genre-filter');

    // NOUVELLE VERIFICATION : Si un élément essentiel manque, on s'arrête.
    if (!searchBar || !genreFilter) {
        console.error(`Erreur: Les éléments 'search-bar' ou 'genre-filter' sont introuvables. Le filtrage et la recherche ne seront pas activés pour ${contentType}.`);
        return; 
    }

    // Populate the genre filter dropdown
    fetchGenres(contentType, genreFilter); // <--- Le code s'arrête souvent ici s'il y a une erreur API

    // Event listener for genre change
    genreFilter.addEventListener('change', () => {
        const selectedGenreId = genreFilter.value;
        if (selectedGenreId) {
            const endpoint = `discover/${contentType}?with_genres=${selectedGenreId}`;
            fetchContent(endpoint, '#content-grid');
        } else {
            // If "All Genres" is selected, reload the default content
            const defaultEndpoint = contentType === 'movie' ? 'movie/now_playing' : 'tv/on_the_air';
            fetchContent(defaultEndpoint, '#content-grid');
        }
    });

    // Event listener for search bar with debounce
    searchBar.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        const query = e.target.value;
        searchTimeout = setTimeout(() => {
            if (query.trim() !== '') {
                const endpoint = `search/${contentType}?query=${encodeURIComponent(query)}`;
                fetchContent(endpoint, '#content-grid');
            } else {
                // If search bar is empty, reload default content
                const defaultEndpoint = contentType === 'movie' ? 'movie/now_playing' : 'tv/on_the_air';
                fetchContent(defaultEndpoint, '#content-grid');
            }
        }, 500); // Debounce time in ms
    });
}

async function fetchGenres(contentType, dropdownElement) {
    try {
        const url = `${BASE_URL}/genre/${contentType}/list?language=fr-FR`;
        const data = await apiFetch(url);
        
        dropdownElement.innerHTML = '<option value="">Tous les genres</option>';
        data.genres.forEach(genre => {
            const option = document.createElement('option');
            option.value = genre.id;
            option.textContent = genre.name;
            dropdownElement.appendChild(option);
        });
    } catch (error) {
        console.error('Erreur lors du chargement des genres:', error);
    }
}

// ===================================================
// CHARGEMENT DE LA PAGE MA LISTE
// ===================================================
function loadMyListPage() {
    const list = getMyList();
    const items = list.map(item => ({
        id: item.id,
        media_type: item.type,
        title: item.title,
        name: item.title,
        poster_path: item.poster_path,
        vote_average: item.vote_average
    }));
    const movies = items.filter(item => item.media_type === 'movie');
    const series = items.filter(item => item.media_type === 'tv');
    const emptySection = document.getElementById('empty-list-section');
    const moviesSection = document.getElementById('movies-list-section');
    const seriesSection = document.getElementById('series-list-section');

    if (emptySection) emptySection.style.display = movies.length + series.length ? 'none' : 'flex';
    if (moviesSection) moviesSection.style.display = movies.length ? 'block' : 'none';
    if (seriesSection) seriesSection.style.display = series.length ? 'block' : 'none';

    if (movies.length) displayContentCards(movies, '#movies-grid');
    if (series.length) displayContentCards(series, '#series-grid');
}


// ===================================================
// EXÉCUTION : CHARGEMENT DU CONTENU RICHE
// ===================================================

const path = window.location.pathname;

if (path.includes('/series.html')) {
    // Page SERIES
    document.getElementById('page-title').textContent = 'Séries';
    setupFilters('tv');
    fetchContent('tv/top_rated', '#row-top-series'); 
    fetchContent('tv/on_the_air', '#content-grid');

} else if (path.includes('/movies.html')) {
    // Page FILMS
    document.getElementById('page-title').textContent = 'Films';
    setupFilters('movie');
    fetchContent('movie/top_rated', '#row-top-movies'); 
    fetchContent('movie/now_playing', '#content-grid');
    
} else if (path.includes('/maliste.html')) {
    // Page MA LISTE
    document.getElementById('page-title').textContent = 'Ma Liste';
    loadMyListPage();

} else {
    // Page ACCUEIL (index.html)
    fetchContent('trending/all/week', '#row-trending', true); 
    fetchContent('discover/movie?with_genres=28', '#row-action'); 
    fetchContent('discover/movie?with_genres=35', '#row-comedy'); 
    fetchContent('discover/tv?with_genres=18', '#row-tv-drama'); 
    fetchContent('discover/tv?with_genres=10765', '#row-tv-scifi'); 
}

    // --- Gestion des Thèmes et du Scroll ---

    const themeToggle = document.getElementById('theme-toggle');
    const body = document.body;
    const THEME_STORAGE_KEY = 'streamflix-theme';
    const themes = ['dark', 'light', 'cinema'];
    let currentThemeIndex = 0;

    const savedTheme = localStorage.getItem(THEME_STORAGE_KEY);
    if(themes.includes(savedTheme)) {
        body.className = `theme-${savedTheme}`;
        currentThemeIndex = themes.indexOf(savedTheme);
    } else {
        body.className = 'theme-dark';
        localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    }
    
    const toggleTheme = () => {
        currentThemeIndex = (currentThemeIndex + 1) % themes.length;
        const newTheme = themes[currentThemeIndex];
        body.className = `theme-${newTheme}`;
        localStorage.setItem(THEME_STORAGE_KEY, newTheme);
    };

    themeToggle.addEventListener('click', toggleTheme);
    
    // Header qui se réduit au scrolls
    const header = document.getElementById('main-header');
    const SCROLL_THRESHOLD = 50; 

    const handleScroll = () => {
        if (window.scrollY > SCROLL_THRESHOLD) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
    };
    window.addEventListener('scroll', handleScroll);
    handleScroll(); 
});
