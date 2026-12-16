package com.canjemtg.service;

import com.canjemtg.dto.NewsDtos.NewsArticleDto;
import com.canjemtg.dto.NewsDtos.UpsertNewsRequest;
import com.canjemtg.entity.AppUser;
import com.canjemtg.entity.NewsArticle;
import com.canjemtg.repository.NewsArticleRepository;
import java.time.LocalDateTime;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
@RequiredArgsConstructor
public class NewsService {

    private final NewsArticleRepository newsArticleRepository;
    private final AuthService authService;

    @Transactional(readOnly = true)
    public List<NewsArticleDto> listAll() {
        return newsArticleRepository.findAllByOrderByPinnedDescCreatedAtDesc().stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public NewsArticleDto create(String token, UpsertNewsRequest req) {
        AppUser admin = authService.requireAdmin(token);
        String category = (req.category() == null || req.category().isBlank())
                ? "Anuncio"
                : req.category().trim();
        String summary = (req.summary() == null || req.summary().isBlank())
                ? buildAutoSummary(req.content())
                : req.summary().trim();

        LocalDateTime now = LocalDateTime.now();
        NewsArticle article = NewsArticle.builder()
                .title(req.title().trim())
                .category(category)
                .summary(summary)
                .content(req.content().trim())
                .authorHandle(admin.getHandle())
                .pinned(Boolean.TRUE.equals(req.pinned()))
                .createdAt(now)
                .updatedAt(now)
                .build();

        return toDto(newsArticleRepository.save(article));
    }

    @Transactional
    public NewsArticleDto update(String token, Long id, UpsertNewsRequest req) {
        authService.requireAdmin(token);
        NewsArticle article = newsArticleRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Noticia no encontrada"));

        article.setTitle(req.title().trim());
        article.setCategory((req.category() == null || req.category().isBlank()) ? "Anuncio" : req.category().trim());
        article.setSummary((req.summary() == null || req.summary().isBlank())
                ? buildAutoSummary(req.content())
                : req.summary().trim());
        article.setContent(req.content().trim());
        if (req.pinned() != null) {
            article.setPinned(req.pinned());
        }
        article.setUpdatedAt(LocalDateTime.now());

        return toDto(newsArticleRepository.save(article));
    }

    @Transactional
    public NewsArticleDto togglePin(String token, Long id) {
        authService.requireAdmin(token);
        NewsArticle article = newsArticleRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Noticia no encontrada"));
        article.setPinned(!Boolean.TRUE.equals(article.getPinned()));
        article.setUpdatedAt(LocalDateTime.now());
        return toDto(newsArticleRepository.save(article));
    }

    @Transactional
    public void delete(String token, Long id) {
        authService.requireAdmin(token);
        if (!newsArticleRepository.existsById(id)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Noticia no encontrada");
        }
        newsArticleRepository.deleteById(id);
    }

    private String buildAutoSummary(String content) {
        String clean = content == null ? "" : content.trim().replaceAll("\\s+", " ");
        return clean.length() > 180 ? clean.substring(0, 177) + "..." : clean;
    }

    private NewsArticleDto toDto(NewsArticle a) {
        return new NewsArticleDto(
                a.getId(),
                a.getTitle(),
                a.getCategory(),
                a.getSummary(),
                a.getContent(),
                a.getAuthorHandle(),
                Boolean.TRUE.equals(a.getPinned()),
                a.getCreatedAt(),
                a.getUpdatedAt()
        );
    }
}
