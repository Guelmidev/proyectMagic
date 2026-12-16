package com.canjemtg.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;

public final class NewsDtos {

    private NewsDtos() {
    }

    public record NewsArticleDto(
            Long id,
            String title,
            String category,
            String summary,
            String content,
            String authorHandle,
            boolean pinned,
            LocalDateTime createdAt,
            LocalDateTime updatedAt) {
    }

    public record UpsertNewsRequest(
            @NotBlank @Size(min = 3, max = 180) String title,
            @Size(max = 40) String category,
            @Size(max = 320) String summary,
            @NotBlank @Size(min = 5, max = 5000) String content,
            Boolean pinned) {
    }
}
