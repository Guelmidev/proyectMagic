package com.canjemtg.config;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI canjeMtgOpenAPI() {
        return new OpenAPI()
            .info(new Info()
                .title("CANJE · MTG API")
                .version("1.0.0")
                .description("API REST para plataforma de mercado, mazos, intercambios y colección de Magic: The Gathering con H2 y Scryfall."));
    }
}
