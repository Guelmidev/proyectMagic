package com.canjemtg.repository;

import com.canjemtg.entity.NewsArticle;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NewsArticleRepository extends JpaRepository<NewsArticle, Long> {

    List<NewsArticle> findAllByOrderByPinnedDescCreatedAtDesc();
}
