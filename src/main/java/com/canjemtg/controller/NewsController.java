package com.canjemtg.controller;

import com.canjemtg.dto.NewsDtos.NewsArticleDto;
import com.canjemtg.dto.NewsDtos.UpsertNewsRequest;
import com.canjemtg.service.NewsService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/news")
@RequiredArgsConstructor
@Tag(name = "Noticias", description = "Tablón de novedades y comunicados de la plataforma")
public class NewsController {

    private final NewsService newsService;

    @GetMapping
    @Operation(summary = "Listar todas las noticias (público)")
    public List<NewsArticleDto> list() {
        return newsService.listAll();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(summary = "Publicar una nueva noticia (solo Admin)")
    public NewsArticleDto create(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @Valid @RequestBody UpsertNewsRequest req) {
        return newsService.create(token, req);
    }

    @PutMapping("/{id}")
    @Operation(summary = "Editar una noticia existente (solo Admin)")
    public NewsArticleDto update(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id,
            @Valid @RequestBody UpsertNewsRequest req) {
        return newsService.update(token, id, req);
    }

    @PatchMapping("/{id}/pin")
    @Operation(summary = "Fijar o desfijar una noticia (solo Admin)")
    public NewsArticleDto togglePin(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        return newsService.togglePin(token, id);
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Eliminar una noticia (solo Admin)")
    public ResponseEntity<Void> delete(
            @RequestHeader(value = "X-Auth-Token", required = false) String token,
            @PathVariable Long id) {
        newsService.delete(token, id);
        return ResponseEntity.noContent().build();
    }
}
